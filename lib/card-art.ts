import type { CardPattern, PhotoMood, StampLook, StampStyle } from "@/lib/db/schema";
import { iconSvg } from "@/lib/stamp-icons";
import { contrastRatio, readableOn } from "@/lib/color";

/**
 * The stamp card's art: card colour, pattern or photo, and the stamps on top. One SVG string drawn
 * by one function, so the designer preview, the web card, the Apple Wallet strip and the Google
 * Wallet hero image are the same picture. Pure and dependency-free so it runs in the browser and in
 * resvg on the server. No text: wallet renderers don't share our fonts.
 */
export type CardArtOptions = {
  brandColor: string;
  pattern: CardPattern;
  stampLook: StampLook;
  /** Stamp ink. Null/undefined picks one that reads on the surface. */
  stampColor?: string | null;
  stampStyle: StampStyle;
  stamps: number;
  total: number;
  /** 1-based positions that bank a bonus reward; drawn with an outer ring. */
  milestones?: number[];
  /** Photo behind the stamps (URL in the browser, data URI for resvg). Replaces the pattern. */
  coverHref?: string | null;
  /** How the photo is treated. Defaults to natural. */
  photoMood?: PhotoMood;
  /** An image to use as the stamp instead of the icon (URL in the browser, data URI for resvg). */
  stampImageHref?: string | null;
  width?: number;
  height?: number;
  /** Index of a stamp that just landed (preview only): it plays the stamp animation. */
  animateIndex?: number | null;
  /** Prefix for SVG ids, so several cards on one page don't share pattern definitions. */
  idPrefix?: string;
};

/** The paper the stamps sit on in the classic and inked looks. */
export const PANEL_PAPER: Record<Exclude<StampLook, "floating">, string> = { classic: "#fdfbf6", inked: "#f6efe0" };

/** The ink a card will actually use: the owner's pick, or one that reads on the surface. */
export function resolveStampInk(o: Pick<CardArtOptions, "brandColor" | "stampLook" | "stampColor">): string {
  if (o.stampColor) return o.stampColor;
  if (o.stampLook === "floating") return readableOn(o.brandColor);
  const paper = PANEL_PAPER[o.stampLook];
  return contrastRatio(o.brandColor, paper) >= 2.2 ? o.brandColor : "#1b1b1b";
}

/** The colour the stamps sit on, for contrast checks in the designer. */
export function stampSurface(o: Pick<CardArtOptions, "brandColor" | "stampLook">): string {
  return o.stampLook === "floating" ? o.brandColor : PANEL_PAPER[o.stampLook];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => (Math.round(n * 10) / 10).toString();

function patternLayer(pattern: CardPattern, fg: string, W: number, H: number, u: number, id: string): string {
  const tile = (w: number, h: number, body: string, extra = "") =>
    `<defs><pattern id="${id}-p" width="${f(w)}" height="${f(h)}" patternUnits="userSpaceOnUse"${extra}>${body}</pattern></defs><rect width="${W}" height="${H}" fill="url(#${id}-p)"/>`;
  switch (pattern) {
    case "dots":
      return tile(14 * u, 14 * u, `<circle cx="${f(3.5 * u)}" cy="${f(3.5 * u)}" r="${f(1.7 * u)}" fill="${fg}" fill-opacity="0.16"/><circle cx="${f(10.5 * u)}" cy="${f(10.5 * u)}" r="${f(1.7 * u)}" fill="${fg}" fill-opacity="0.16"/>`);
    case "stripes":
      return tile(18 * u, 18 * u, `<rect width="${f(9 * u)}" height="${f(18 * u)}" fill="${fg}" fill-opacity="0.09"/>`, ` patternTransform="rotate(35)"`);
    case "gingham":
      return tile(20 * u, 20 * u, `<rect width="${f(10 * u)}" height="${f(20 * u)}" fill="${fg}" fill-opacity="0.1"/><rect width="${f(20 * u)}" height="${f(10 * u)}" fill="${fg}" fill-opacity="0.1"/>`);
    case "waves":
      return tile(28 * u, 14 * u, `<path d="M0 ${f(7 * u)}Q${f(7 * u)} 0 ${f(14 * u)} ${f(7 * u)}T${f(28 * u)} ${f(7 * u)}" fill="none" stroke="${fg}" stroke-opacity="0.15" stroke-width="${f(1.8 * u)}"/>`);
    case "beans": {
      const s = (0.55 * u).toFixed(3);
      const bean = (x: number, y: number, r: number) => `<g transform="translate(${f(x * u)} ${f(y * u)}) rotate(${r}) scale(${s}) translate(-12 -12)">${iconSvg("bean", fg)}</g>`;
      return tile(32 * u, 32 * u, `<g opacity="0.13">${bean(8, 8, 10)}${bean(24, 24, -40)}</g>`);
    }
    case "terrazzo":
    case "confetti": {
      const r = rng(pattern === "terrazzo" ? 7 : 11);
      const tints = pattern === "confetti" ? [fg, "#d49a2a", "#f7f2e9", "#e8a39a"] : [fg, fg, "#d49a2a"];
      const bits: string[] = [];
      const n = Math.round((W * H) / (pattern === "confetti" ? 260 * u * u : 210 * u * u));
      for (let i = 0; i < n; i++) {
        const x = r() * W;
        const y = r() * H;
        const c = tints[Math.floor(r() * tints.length)];
        const o = (pattern === "confetti" ? 0.28 : 0.13) + r() * 0.1;
        const a = Math.round(r() * 180);
        if (pattern === "confetti") {
          bits.push(r() < 0.5
            ? `<rect x="${f(x)}" y="${f(y)}" width="${f(5 * u)}" height="${f(2.2 * u)}" rx="${f(1 * u)}" fill="${c}" fill-opacity="${o.toFixed(2)}" transform="rotate(${a} ${f(x)} ${f(y)})"/>`
            : `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.5 * u)}" fill="${c}" fill-opacity="${o.toFixed(2)}"/>`);
        } else {
          const s = (1.4 + r() * 2.8) * u;
          bits.push(`<path d="M${f(x)} ${f(y)}l${f(s)} ${f(s * 0.3)}l${f(-s * 0.3)} ${f(s * 0.9)}l${f(-s * 0.9)} ${f(-s * 0.2)}z" fill="${c}" fill-opacity="${o.toFixed(2)}" transform="rotate(${a} ${f(x)} ${f(y)})"/>`);
        }
      }
      return bits.join("");
    }
    default:
      return "";
  }
}

const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Darkening/tint laid over a photo so stamps stay readable. */
function photoOverlay(mood: PhotoMood, look: StampLook, brandColor: string, W: number, H: number): string {
  if (mood === "tinted") return `<rect width="${W}" height="${H}" fill="${brandColor}" fill-opacity="0.58"/>`;
  const dark = mood === "moody" ? (look === "floating" ? 0.52 : 0.4) : look === "floating" ? 0.3 : 0;
  return dark ? `<rect width="${W}" height="${H}" fill="#000" fill-opacity="${dark}"/>` : "";
}

const INK_TILT = [-12, 7, -4, 11, -8, 4, -14, 9, -2, 6, -10, 13];

export function renderCardArtSvg(o: CardArtOptions): string {
  const W = o.width ?? 375;
  const H = o.height ?? 123;
  const u = H / 123;
  const id = o.idPrefix ?? "art";
  const total = Math.max(1, o.total);
  const stamps = Math.max(0, Math.min(o.stamps, total));
  const milestones = o.milestones ?? [];
  const fg = readableOn(o.brandColor);
  const ink = resolveStampInk(o);
  const onInk = readableOn(ink);
  const look = o.stampLook;

  const rows = total <= 6 ? 1 : total <= 12 ? 2 : 3;
  const perRow = Math.ceil(total / rows);

  const parts: string[] = [`<rect width="${W}" height="${H}" fill="${o.brandColor}"/>`];
  if (o.coverHref) {
    parts.push(`<image href="${attr(o.coverHref)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>`);
    parts.push(photoOverlay(o.photoMood ?? "natural", look, o.brandColor, W, H));
  } else {
    parts.push(patternLayer(o.pattern, fg, W, H, u, id));
  }

  // Panel and grid area.
  const margin = 10 * u;
  let gx = margin;
  let gy = margin;
  let gw = W - margin * 2;
  let gh = H - margin * 2;
  if (look !== "floating") {
    parts.push(`<rect x="${f(gx)}" y="${f(gy)}" width="${f(gw)}" height="${f(gh)}" rx="${f(16 * u)}" fill="${PANEL_PAPER[look]}"/>`);
    gx += 16 * u;
    gw -= 32 * u;
    gy += 10 * u;
    gh -= 20 * u;
  } else {
    gx += 8 * u;
    gw -= 16 * u;
    gy += 2 * u;
    gh -= 4 * u;
  }
  const cellW = gw / perRow;
  const cellH = gh / rows;
  const r = Math.min(cellW * 0.4, cellH * 0.42, 24 * u);

  for (let i = 0; i < total; i++) {
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? total - perRow * (rows - 1) : perRow;
    const col = i - row * perRow;
    const cx = gx + (gw - cellW * inRow) / 2 + cellW * col + cellW / 2;
    const cy = gy + cellH * row + cellH / 2;
    const filled = i < stamps;
    const iconScale = (r * 1.15) / 24;
    const stampImg = o.stampImageHref ? attr(o.stampImageHref) : null;
    // The owner's own stamp image, fitted inside a circle of radius `rad`.
    const image = (rad: number, key: string, opacity = 1) => {
      const side = rad * 1.62;
      return `<clipPath id="${id}-${key}${i}"><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rad)}"/></clipPath>` +
        `<image href="${stampImg}" x="${f(cx - side / 2)}" y="${f(cy - side / 2)}" width="${f(side)}" height="${f(side)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id}-${key}${i})"${opacity < 1 ? ` opacity="${opacity}"` : ""}/>`;
    };
    const icon = (color: string, scale = iconScale) => `<g transform="translate(${f(cx - 12 * scale)} ${f(cy - 12 * scale)}) scale(${scale.toFixed(4)})">${iconSvg(o.stampStyle, color)}</g>`;
    const lineFaint = look === "floating" ? fg : ink;
    let cell = "";

    if (milestones.includes(i + 1)) {
      cell += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r + 3.2 * u)}" fill="none" stroke="${lineFaint}" stroke-opacity="0.7" stroke-width="${f(1.4 * u)}" stroke-dasharray="${f(3 * u)} ${f(2 * u)}"/>`;
    }
    if (filled) {
      if (look === "inked") {
        const tilt = INK_TILT[i % INK_TILT.length];
        cell += `<g transform="rotate(${tilt} ${f(cx)} ${f(cy)})" opacity="0.9">` +
          `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 1.2 * u)}" fill="${ink}" fill-opacity="0.08" stroke="${ink}" stroke-width="${f(2.4 * u)}"/>` +
          `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 5 * u)}" fill="none" stroke="${ink}" stroke-width="${f(0.9 * u)}"/>` +
          (stampImg ? image(r - 6 * u, "i") : icon(ink, (r * 1.0) / 24)) +
          `</g>`;
      } else if (stampImg) {
        cell += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="#fff"${look === "classic" ? ` stroke="${ink}" stroke-width="${f(2 * u)}"` : ""}/>` + image(r - 1.5 * u, "s");
      } else {
        cell += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${ink}"/>` + icon(onInk);
      }
    } else if (look === "floating") {
      cell += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 1 * u)}" fill="${fg}" fill-opacity="0.12" stroke="${fg}" stroke-opacity="0.55" stroke-width="${f(1.5 * u)}" stroke-dasharray="${f(3.2 * u)} ${f(2.6 * u)}"/>`;
    } else {
      cell += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 1 * u)}" fill="none" stroke="${ink}" stroke-opacity="${look === "inked" ? 0.3 : 0.38}" stroke-width="${f(1.6 * u)}"${look === "inked" ? ` stroke-dasharray="${f(3.2 * u)} ${f(2.6 * u)}"` : ""}/>`;
    }
    // The last slot hints at the reward.
    if (!filled && i === total - 1) {
      cell += stampImg ? image(r - 3 * u, "h", 0.3) : `<g opacity="0.32">${icon(lineFaint, (r * 0.9) / 24)}</g>`;
    }
    if (filled && o.animateIndex === i) cell = `<g class="pl-stamp-new">${cell}</g>`;
    parts.push(cell);
  }

  const anim = o.animateIndex != null
    ? `<style>.pl-stamp-new{transform-box:fill-box;transform-origin:center;animation:pl-stamp-in .42s cubic-bezier(.2,1.4,.4,1) both}@keyframes pl-stamp-in{0%{opacity:0;transform:scale(1.7)}60%{opacity:1}100%{opacity:1;transform:scale(1)}}@media (prefers-reduced-motion:reduce){.pl-stamp-new{animation:none}}</style>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${anim}${parts.join("")}</svg>`;
}

/** A square swatch of one pattern on the card colour, for the designer's pattern picker. */
export function renderPatternSwatchSvg(pattern: CardPattern, brandColor: string, id: string, size = 64): string {
  const fg = readableOn(brandColor);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${brandColor}"/>${patternLayer(pattern, fg, size, size, size / 70, id)}</svg>`;
}
