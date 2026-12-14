import { Resvg } from "@resvg/resvg-js";
import type { Shop } from "@/lib/db/schema";
import { renderCardArtSvg } from "@/lib/card-art";
import { bonusStampPositions } from "@/lib/domain/tiers";

export type ArtShop = Pick<Shop, "brandColor" | "pattern" | "stampLook" | "stampColor" | "stampStyle" | "stampsRequired" | "coverUrl" | "photoMood" | "stampImageUrl" | "rewardTiers" | "rewardText">;

const imageCache = new Map<string, { at: number; data: string | null }>();
const IMAGE_TTL_MS = 10 * 60 * 1000;

/** A stored image as a data URI for resvg (which can't fetch). Null if it won't load. */
async function imageDataUri(url: string | null): Promise<string | null> {
  if (!url) return null;
  const hit = imageCache.get(url);
  if (hit && Date.now() - hit.at < IMAGE_TTL_MS) return hit.data;
  let data: string | null = null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const type = res.headers.get("content-type") ?? "image/jpeg";
      data = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
    }
  } catch (e) {
    console.error("[wallet] image fetch failed", url, e);
  }
  imageCache.set(url, { at: Date.now(), data });
  return data;
}

/**
 * The card art as a PNG: Apple's strip (375×123 pt) or Google's hero image. Same picture as the
 * designer preview because both come from renderCardArtSvg.
 */
export async function renderCardArtPng(shop: ArtShop, stamps: number, { width = 375, height = 123, scale = 1 }: { width?: number; height?: number; scale?: number } = {}): Promise<Buffer> {
  const svg = renderCardArtSvg({
    brandColor: shop.brandColor,
    pattern: shop.pattern,
    stampLook: shop.stampLook,
    stampColor: shop.stampColor,
    stampStyle: shop.stampStyle,
    stamps,
    total: shop.stampsRequired,
    milestones: bonusStampPositions(shop),
    coverHref: await imageDataUri(shop.coverUrl),
    photoMood: shop.photoMood,
    stampImageHref: await imageDataUri(shop.stampImageUrl),
    width,
    height,
  });
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: Math.round(width * scale) } });
  return Buffer.from(resvg.render().asPng());
}
