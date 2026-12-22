import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import type { Shop } from "@/lib/db/schema";
import { renderBadgeSvg } from "@/lib/card-art";
import { imageDataUri } from "./strip-image";

/**
 * The café's own mark, cut to each wallet's shapes. Passes carry the café's brand and never ours: without a
 * logo, the café's stamp stands in for one.
 */
export type BrandShop = Pick<Shop, "logoUrl" | "brandColor" | "stampStyle" | "stampImageUrl">;

/** Apple's logo box, in points: 50 tall, 50 to 160 wide. */
const LOGO_H = 50;
const LOGO_MAX_W = 160;
/** Google asks for at least 660 px square with a 15% margin, and crops it to a circle. */
export const GOOGLE_LOGO_PX = 660;
/** Lock-screen and notification icon, in points. */
const ICON_PT = 38;

type Logo = { png: Buffer; width: number; height: number; opaque: boolean; light: boolean };
type Cached = { at: number; logo: Logo | null };
const cache = new Map<string, Cached>();
const TTL_MS = 10 * 60_000;

/** The uploaded logo, trimmed of empty margins, with what we need to know to place it. Null if it won't load. */
async function loadLogo(url: string | null): Promise<Logo | null> {
  if (!url) return null;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.logo;
  let logo: Logo | null = null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`logo fetch ${res.status}`);
    logo = await readLogo(Buffer.from(await res.arrayBuffer()));
  } catch (e) {
    console.warn("[wallet] logo load failed, using the stamp instead", e);
  }
  cache.set(url, { at: Date.now(), logo });
  return logo;
}

export async function readLogo(src: Buffer): Promise<Logo> {
  const full = await sharp(src, { density: 300 }).resize(1200, 1200, { fit: "inside", withoutEnlargement: true }).ensureAlpha().png().toBuffer();
  const opaque = (await sharp(full).stats()).isOpaque;
  let png = full;
  if (!opaque) {
    // Transparent margins would shrink the mark and push the café's name away from it.
    try { png = await sharp(full).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 8 }).png().toBuffer(); } catch { /* nothing to trim */ }
  }
  const { data, info } = await sharp(png).resize(48, 48, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 128) continue;
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    n++;
  }
  const meta = await sharp(png).metadata();
  return { png, width: meta.width ?? 1, height: meta.height ?? 1, opaque, light: n > 0 && sum / n > 170 };
}

const rasterize = (svg: string, px: number) => Buffer.from(new Resvg(svg, { fitTo: { mode: "width", value: px }, font: { loadSystemFonts: false } }).render().asPng());

async function badge(shop: BrandShop, px: number, shape: "disc" | "tile"): Promise<Buffer> {
  return rasterize(renderBadgeSvg({ brandColor: shop.brandColor, stampStyle: shop.stampStyle, stampImageHref: await imageDataUri(shop.stampImageUrl) }, { size: 100, shape }), px);
}

/** A square of the café's logo on a background it reads on, for places that crop to a circle or rounded square. */
export async function brandTile(shop: BrandShop, px: number, inset = 0.15): Promise<Buffer> {
  const logo = await loadLogo(shop.logoUrl);
  if (!logo) return badge(shop, px, "tile");
  const squarish = logo.width / logo.height < 1.2 && logo.height / logo.width < 1.2;
  if (logo.opaque && squarish) return sharp(logo.png).resize(px, px, { fit: "cover" }).png().toBuffer();
  const background = logo.opaque ? await cornerColour(logo.png) : logo.light ? shop.brandColor : "#fdfbf6";
  const box = Math.round(px * (1 - inset * 2));
  const mark = await sharp(logo.png).resize(box, box, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: px, height: px, channels: 4, background } }).composite([{ input: mark, gravity: "centre" }]).png().toBuffer();
}

async function cornerColour(png: Buffer): Promise<{ r: number; g: number; b: number }> {
  const [r, g, b] = await sharp(png).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  return { r, g, b };
}

/** Size of the logo on an Apple pass, in points. */
function logoBox(logo: Pick<Logo, "width" | "height">): { w: number; h: number } {
  const k = Math.min(LOGO_H / logo.height, LOGO_MAX_W / logo.width);
  return { w: Math.max(1, Math.round(logo.width * k)), h: Math.max(1, Math.round(logo.height * k)) };
}

/** A logo wide enough to be a wordmark already says the café's name, so the pass doesn't repeat it. */
export async function logoIsWordmark(logoUrl: string | null): Promise<boolean> {
  const logo = await loadLogo(logoUrl);
  return !!logo && logo.width / logo.height >= 2.4;
}

type Scaled<N extends string> = Record<`${N}.png` | `${N}@2x.png` | `${N}@3x.png`, Buffer>;
async function atScales<N extends string>(name: N, draw: (scale: number) => Promise<Buffer>): Promise<Scaled<N>> {
  const [a, b, c] = await Promise.all([1, 2, 3].map(draw));
  return { [`${name}.png`]: a, [`${name}@2x.png`]: b, [`${name}@3x.png`]: c } as Scaled<N>;
}

/** Apple's logo images, cut to the logo's own width so the café's name sits right beside it. */
export async function appleLogoSet(shop: BrandShop): Promise<Scaled<"logo">> {
  const logo = await loadLogo(shop.logoUrl);
  if (!logo) return atScales("logo", (k) => badge(shop, LOGO_H * k, "disc"));
  const { w, h } = logoBox(logo);
  return atScales("logo", async (k) => {
    const img = sharp(logo.png).resize(w * k, h * k, { fit: "fill" });
    if (!logo.opaque) return img.png().toBuffer();
    // A solid picture gets soft corners, so it looks placed rather than pasted.
    const mask = Buffer.from(`<svg width="${w * k}" height="${h * k}"><rect width="100%" height="100%" rx="${9 * k}"/></svg>`);
    return img.composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  });
}

/** The icon iOS shows beside this café's lock-screen updates. */
export async function appleIconSet(shop: BrandShop): Promise<Scaled<"icon">> {
  return atScales("icon", (k) => brandTile(shop, ICON_PT * k, 0.12));
}
