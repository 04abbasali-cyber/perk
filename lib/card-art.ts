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

/** Apple's store-card strip, in points. The designer, the web card and the pass all use this shape. */
export const STRIP_W = 375;
export const STRIP_H = 144;
/** Google Wallet's loyalty hero image, in pixels. Much taller, so the stamps rearrange and grow. */
export const HERO_W = 1032;
export const HERO_H = 812;

/** The paper the stamps sit on in the classic, inked and punched looks. */
export const PANEL_PAPER: Record<Exclude<StampLook, "floating">, string> = { classic: "#fdfbf6", inked: "#f6efe0", punched: "#faf4e6" };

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
    case "checker":
      return tile(24 * u, 24 * u, `<path d="M0 0h${f(12 * u)}v${f(12 * u)}h${f(-12 * u)}zM${f(12 * u)} ${f(12 * u)}h${f(12 * u)}v${f(12 * u)}h${f(-12 * u)}z" fill="${fg}" fill-opacity="0.1"/>`);
    case "scallops": {
      const ring = (x: number, y: number) => [10, 6.2, 2.4].map((r) => `<circle cx="${f(x * u)}" cy="${f(y * u)}" r="${f(r * u)}"/>`).join("");
      return tile(20 * u, 10 * u, `<g fill="none" stroke="${fg}" stroke-opacity="0.15" stroke-width="${f(1.2 * u)}">${ring(10, 10)}${ring(0, 5)}${ring(20, 5)}</g>`);
    }
    case "sunburst": {
      // Rays from behind the bottom edge, where a rising sun would be.
      const cx = W / 2;
      const cy = H * 1.05;
      const R = W + H;
      const n = 30;
      let d = "";
      for (let i = 0; i < n; i += 2) {
        const a = Math.PI + (Math.PI * i) / n;
        const b = Math.PI + (Math.PI * (i + 1)) / n;
        d += `M${f(cx)} ${f(cy)}L${f(cx + R * Math.cos(a))} ${f(cy + R * Math.sin(a))}L${f(cx + R * Math.cos(b))} ${f(cy + R * Math.sin(b))}z`;
      }
      return `<path d="${d}" fill="${fg}" fill-opacity="0.1"/>`;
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

/** A ribboned box in the 24-unit icon space: "the reward is here". */
const GIFT = "M3.8 8.6h7.4v3.7H3.8zM12.8 8.6h7.4v3.7h-7.4zM5 13.6h6.2v7H6.2A1.2 1.2 0 0 1 5 19.4zM12.8 13.6H19v5.8a1.2 1.2 0 0 1-1.2 1.2h-5z";
const GIFT_BOW = "M12 7.6C9.3 7.6 7 7 7 5.2c0-1.2 1-1.9 2-1.9 1.7 0 3 2 3 4.3 0-2.3 1.3-4.3 3-4.3 1 0 2 .7 2 1.9 0 1.8-2.3 2.4-5 2.4z";
const giftSvg = (color: string) => `<path d="${GIFT}" fill="${color}"/><path d="${GIFT_BOW}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linejoin="round"/>`;

/** A scalloped seal of outer radius `r`: marks the slots that pay out. */
function sealPath(cx: number, cy: number, r: number, n = 12): string {
  const base = r / (1 + 0.62 * Math.sin(Math.PI / n));
  const bump = base * Math.sin(Math.PI / n) * 1.04;
  let d = "";
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n - Math.PI / 2;
    const x = f2(cx + base * Math.cos(a));
    const y = f2(cy + base * Math.sin(a));
    d += i === 0 ? `M${x} ${y}` : `A${f2(bump)} ${f2(bump)} 0 0 1 ${x} ${y}`;
  }
  return `${d}z`;
}
const f2 = (n: number) => (Math.round(n * 100) / 100).toString();

/** The paper ticket: plain corners, with a half-moon bite in each short side or a perforated edge all round. */
function paperPath(look: Exclude<StampLook, "floating">, x: number, y: number, w: number, h: number, u: number): string {
  if (look === "inked") {
    // Postage-stamp perforations: evenly spaced bites along every side.
    const step = 9 * u;
    const nx = Math.max(3, Math.round(w / step));
    const ny = Math.max(3, Math.round(h / step));
    const side = (n: number, len: number, dx: number, dy: number) => {
      const s = len / n;
      const b = s * 0.27;
      const flat = s / 2 - b;
      let d = "";
      for (let i = 0; i < n; i++) d += `l${f2(dx * flat)} ${f2(dy * flat)}a${f2(b)} ${f2(b)} 0 0 0 ${f2(dx * b * 2)} ${f2(dy * b * 2)}l${f2(dx * flat)} ${f2(dy * flat)}`;
      return d;
    };
    return `M${f2(x)} ${f2(y)}${side(nx, w, 1, 0)}${side(ny, h, 0, 1)}${side(nx, w, -1, 0)}${side(ny, h, 0, -1)}z`;
  }
  const r = (look === "punched" ? 10 : 14) * u;
  const n = look === "classic" ? 6.5 * u : 0;
  const mid = y + h / 2;
  const bite = (dir: 1 | -1) => (n ? `V${f2(mid - dir * n)}A${f2(n)} ${f2(n)} 0 0 0 ${f2(dir === 1 ? x + w : x)} ${f2(mid + dir * n)}` : "");
  return `M${f2(x + r)} ${f2(y)}H${f2(x + w - r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(x + w)} ${f2(y + r)}${bite(1)}V${f2(y + h - r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(x + w - r)} ${f2(y + h)}` +
    `H${f2(x + r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(x)} ${f2(y + h - r)}${bite(-1)}V${f2(y + r)}A${f2(r)} ${f2(r)} 0 0 1 ${f2(x + r)} ${f2(y)}z`;
}

/** Stamps per row, fullest rows first: 10 in 3 rows is 4, 3, 3. */
function rowCounts(total: number, rows: number): number[] {
  const base = Math.floor(total / rows);
  const extra = total % rows;
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0));
}

export type Slot = { x: number; y: number };

/** Where each stamp goes, and how big. The strip keeps to three rows; a taller picture takes whatever fits biggest. */
export function layoutSlots(total: number, look: StampLook, W: number, H: number): { slots: Slot[]; r: number; panel: { x: number; y: number; w: number; h: number }; u: number } {
  const u = Math.min(W / STRIP_W, H / STRIP_H);
  const m = 10 * u;
  const panel = { x: m, y: m, w: W - m * 2, h: H - m * 2 };
  const px = (look === "floating" ? 4 : 14) * u;
  const py = (look === "floating" ? 0 : 7) * u;
  const gx = panel.x + px;
  const gy = panel.y + py;
  const gw = panel.w - px * 2;
  const gh = panel.h - py * 2;
  const fit = (rows: number) => {
    const counts = rowCounts(total, rows);
    const cell = { w: gw / counts[0], h: gh / rows };
    return { counts, cell, r: Math.min(cell.w * 0.43, cell.h * 0.43, (W / H > 2 ? 28 : 40) * u) };
  };
  let rows = total <= 6 ? 1 : total <= 12 ? 2 : 3;
  if (W / H <= 2) {
    // An even grid wins unless an uneven one makes the stamps clearly bigger.
    let best = 0;
    for (let n = 1; n <= Math.min(total, 6); n++) {
      const score = fit(n).r * (total % n === 0 ? 1.12 : 1);
      if (score > best) { best = score; rows = n; }
    }
  }
  const { counts, cell, r } = fit(rows);
  // One row on paper gets a slimmer ticket, so the stamps don't float in white space.
  if (look !== "floating" && rows === 1) {
    const h = Math.min(panel.h, r * 2 + 44 * u);
    panel.y += (panel.h - h) / 2;
    panel.h = h;
  }
  // Keep a loose row together instead of spreading it edge to edge.
  const stepX = Math.min(cell.w, r * 2.75);
  const stepY = Math.min(cell.h, r * 2.6);
  const slots: Slot[] = [];
  counts.forEach((n, row) => {
    for (let c = 0; c < n; c++) slots.push({ x: gx + gw / 2 + (c - (n - 1) / 2) * stepX, y: gy + gh / 2 + (row - (rows - 1) / 2) * stepY });
  });
  return { slots, r, panel, u };
}

/** The picture in two parts, for pages that animate single stamps: everything behind, and one group per slot. */
export function renderCardArtLayers(o: CardArtOptions): { base: string; cells: string[] } {
  const W = o.width ?? STRIP_W;
  const H = o.height ?? STRIP_H;
  const id = o.idPrefix ?? "art";
  const total = Math.max(1, o.total);
  const stamps = Math.max(0, Math.min(o.stamps, total));
  const milestones = o.milestones ?? [];
  const fg = readableOn(o.brandColor);
  const ink = resolveStampInk(o);
  const look = o.stampLook;
  // Stamps straight on the art let the card colour show through the icon when it reads.
  const onInk = look === "floating" && contrastRatio(o.brandColor, ink) >= 3 ? o.brandColor : readableOn(ink);
  const { slots, r, panel, u } = layoutSlots(total, look, W, H);
  const stampImg = o.stampImageHref ? attr(o.stampImageHref) : null;

  // The pass around this picture is a flat colour, so the art fades into it at the top and bottom:
  // the stamps look printed on the pass instead of pasted across it.
  const defs = `<defs><linearGradient id="${id}-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".2" stop-color="#fff"/><stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="${id}-m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#${id}-f)"/></mask>` +
    `<radialGradient id="${id}-g" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="${fg}" stop-opacity=".16"/><stop offset="1" stop-color="${fg}" stop-opacity="0"/></radialGradient></defs>`;
  const parts: string[] = [defs, `<rect width="${W}" height="${H}" fill="${o.brandColor}"/>`];
  if (o.coverHref) {
    parts.push(`<g mask="url(#${id}-m)"><image href="${attr(o.coverHref)}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>${photoOverlay(o.photoMood ?? "natural", look, o.brandColor, W, H)}</g>`);
  } else {
    parts.push(`<g mask="url(#${id}-m)"><rect width="${W}" height="${H}" fill="url(#${id}-g)"/>${patternLayer(o.pattern, fg, W, H, u, id)}</g>`);
  }

  if (look !== "floating") {
    const d = paperPath(look, panel.x, panel.y, panel.w, panel.h, u);
    parts.push(`<path d="${d}" fill="#000" fill-opacity=".1" transform="translate(0 ${f(2.6 * u)})"/><path d="${d}" fill="#000" fill-opacity=".14" transform="translate(0 ${f(1.1 * u)})"/><path d="${d}" fill="${PANEL_PAPER[look]}"/>`);
    if (look === "punched") {
      const g = 4 * u;
      parts.push(`<rect x="${f(panel.x + g)}" y="${f(panel.y + g)}" width="${f(panel.w - g * 2)}" height="${f(panel.h - g * 2)}" rx="${f(7 * u)}" fill="none" stroke="${ink}" stroke-opacity=".28" stroke-width="${f(0.9 * u)}"/>`);
    }
  }

  const cells = slots.map(({ x: cx, y: cy }, i) => {
    const filled = i < stamps;
    const pays = i === total - 1 || milestones.includes(i + 1);
    const next = i === stamps;
    const at = `cx="${f(cx)}" cy="${f(cy)}"`;
    const line = look === "floating" ? fg : ink;
    const disc = (rad: number, attrs: string) => `<circle ${at} r="${f(rad)}" ${attrs}/>`;
    // Slots that pay out are scalloped seals; the rest are round.
    const shape = (rad: number, attrs: string) => (pays ? `<path d="${sealPath(cx, cy, rad * 1.08)}" ${attrs}/>` : disc(rad, attrs));
    const place = (body: string, size: number) => {
      const s = size / 24;
      return `<g transform="translate(${f2(cx - 12 * s)} ${f2(cy - 12 * s)}) scale(${s.toFixed(4)})">${body}</g>`;
    };
    // The owner's own stamp image, fitted inside a circle of radius `rad`.
    const image = (rad: number, key: string, opacity = 1) => {
      const side = rad * 1.62;
      return `<clipPath id="${id}-${key}${i}"><circle ${at} r="${f(rad)}"/></clipPath>` +
        `<image href="${stampImg}" x="${f(cx - side / 2)}" y="${f(cy - side / 2)}" width="${f(side)}" height="${f(side)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id}-${key}${i})"${opacity < 1 ? ` opacity="${opacity}"` : ""}/>`;
    };
    const mark = (color: string, size: number, key: string, opacity = 1) =>
      stampImg ? image(size * 0.72, key, opacity) : opacity < 1 ? `<g opacity="${opacity}">${place(iconSvg(o.stampStyle, color), size)}</g>` : place(iconSvg(o.stampStyle, color), size);
    const shadow = `<g transform="translate(0 ${f(1.3 * u)})">${shape(r, `fill="#000" fill-opacity=".2"`)}</g>`;
    let cell = "";

    if (look === "punched") {
      // A printed slot; once stamped, a real hole with the card colour behind it.
      if (filled) {
        const hole = contrastRatio(o.brandColor, PANEL_PAPER.punched) >= 2.2 ? o.brandColor : ink;
        const jx = ((i * 7) % 5 - 2) * 0.35 * u;
        const jy = ((i * 11) % 5 - 2) * 0.35 * u;
        cell = `<g transform="translate(${f2(jx)} ${f2(jy)})">${shape(r, `fill="${hole}"`)}` +
          `<path d="M${f2(cx - r * 0.94)} ${f2(cy - r * 0.1)}A${f2(r * 0.95)} ${f2(r * 0.95)} 0 0 1 ${f2(cx + r * 0.94)} ${f2(cy - r * 0.1)}A${f2(r * 1.06)} ${f2(r * 1.06)} 0 0 0 ${f2(cx - r * 0.94)} ${f2(cy - r * 0.1)}z" fill="#000" fill-opacity=".38"/>` +
          `<g opacity=".9">${mark(o.stampColor && contrastRatio(o.stampColor, hole) >= 2 ? o.stampColor : readableOn(hole), r * 1.02, "s")}</g></g>`;
      } else {
        cell = shape(r - 0.6 * u, `fill="${ink}" fill-opacity="${pays ? 0.1 : 0.04}" stroke="${ink}" stroke-opacity="${next || pays ? 0.75 : 0.36}" stroke-width="${f(1.1 * u)}"${pays ? "" : ` stroke-dasharray="${f(2.6 * u)} ${f(2 * u)}"`}`) +
          (pays ? place(giftSvg(ink), r * 1.05) : mark(ink, r * 0.95, "e", 0.2));
      }
    } else if (filled && look === "inked") {
      const tilt = INK_TILT[i % INK_TILT.length];
      const rnd = rng(31 + i);
      // Flecks of bare paper, like a stamp that didn't quite take everywhere.
      const flecks = Array.from({ length: 9 }, () => {
        const a = rnd() * 2 * Math.PI;
        const d = Math.sqrt(rnd()) * r * 0.95;
        return `<circle cx="${f2(cx + d * Math.cos(a))}" cy="${f2(cy + d * Math.sin(a))}" r="${f2((0.35 + rnd() * 0.75) * u)}"/>`;
      }).join("");
      cell = `<g transform="rotate(${tilt} ${f(cx)} ${f(cy)})" opacity=".92">` +
        shape(r - 0.8 * u, `fill="${ink}" fill-opacity=".12" stroke="${ink}" stroke-width="${f(2.3 * u)}"`) +
        disc(r - 4.6 * u, `fill="none" stroke="${ink}" stroke-width="${f(0.9 * u)}"`) +
        mark(ink, r * 1.02, "i") + `<g fill="${PANEL_PAPER.inked}">${flecks}</g></g>`;
    } else if (filled && stampImg) {
      cell = shadow + shape(r, `fill="#fff"${look === "classic" ? ` stroke="${ink}" stroke-width="${f(1.8 * u)}"` : ""}`) + image(r - 1.5 * u, "s");
    } else if (filled) {
      // An enamel badge: soft drop shadow, a hairline ring inside the edge, a glint along the top.
      cell = shadow + shape(r, `fill="${ink}"`) +
        `<path d="M${f2(cx - r * 0.72)} ${f2(cy - r * 0.42)}A${f2(r * 0.84)} ${f2(r * 0.84)} 0 0 1 ${f2(cx + r * 0.72)} ${f2(cy - r * 0.42)}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="${f(1.1 * u)}" stroke-linecap="round"/>` +
        disc(r * 0.84, `fill="none" stroke="${onInk}" stroke-opacity=".22" stroke-width="${f(0.8 * u)}"`) +
        mark(onInk, r * 1.16, "s");
    } else if (look === "floating") {
      cell = shape(r - 0.6 * u, `fill="${o.coverHref ? "#000" : fg}" fill-opacity="${o.coverHref ? 0.28 : pays ? 0.18 : 0.1}" stroke="${line}" stroke-opacity="${next || pays ? 0.85 : 0.42}" stroke-width="${f(1.2 * u)}"`) +
        (pays ? place(giftSvg(line), r * 1.05) : "");
    } else {
      cell = shape(r - 0.6 * u, `fill="${ink}" fill-opacity="${pays ? 0.12 : 0.06}" stroke="${ink}" stroke-opacity="${next || pays ? 0.7 : 0.26}" stroke-width="${f(1.1 * u)}"${look === "inked" ? ` stroke-dasharray="${f(2.8 * u)} ${f(2.2 * u)}"` : ""}`) +
        (pays ? place(giftSvg(ink), r * 1.05) : "");
    }
    const fresh = filled && o.animateIndex === i;
    return `<g data-slot="${i + 1}" data-state="${filled ? "on" : pays ? "goal" : "off"}"${fresh ? ' class="pl-stamp-new"' : ""}>${cell}</g>`;
  });
  return { base: parts.join(""), cells };
}

export function renderCardArtSvg(o: CardArtOptions): string {
  const W = o.width ?? STRIP_W;
  const H = o.height ?? STRIP_H;
  const { base, cells } = renderCardArtLayers(o);

  const anim = o.animateIndex != null
    ? `<style>.pl-stamp-new{transform-box:fill-box;transform-origin:center;animation:pl-stamp-in .42s cubic-bezier(.2,1.4,.4,1) both}@keyframes pl-stamp-in{0%{opacity:0;transform:scale(1.7)}60%{opacity:1}100%{opacity:1;transform:scale(1)}}@media (prefers-reduced-motion:reduce){.pl-stamp-new{animation:none}}</style>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${anim}${base}${cells.join("")}</svg>`;
}

/**
 * The café's stand-in logo: its stamp on a paper disc, or on a full tile of the card colour (for app-style
 * icons, which the phone crops itself). `inset` leaves room for Google's circular crop.
 */
export function renderBadgeSvg(o: Pick<CardArtOptions, "brandColor" | "stampStyle" | "stampImageHref">, { size = 100, shape = "disc" }: { size?: number; shape?: "disc" | "tile" } = {}): string {
  const c = size / 2;
  const ink = resolveStampInk({ brandColor: o.brandColor, stampLook: "classic", stampColor: null });
  const r = shape === "disc" ? c : size * 0.36;
  const icon = r * 1.24;
  const s = icon / 24;
  const mark = o.stampImageHref
    ? `<clipPath id="b"><circle cx="${c}" cy="${c}" r="${f2(r * 0.94)}"/></clipPath><image href="${attr(o.stampImageHref)}" x="${f2(c - r * 0.76)}" y="${f2(c - r * 0.76)}" width="${f2(r * 1.52)}" height="${f2(r * 1.52)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#b)"/>`
    : `<g transform="translate(${f2(c - 12 * s)} ${f2(c - 12 * s)}) scale(${s.toFixed(4)})">${iconSvg(o.stampStyle, ink)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    (shape === "tile" ? `<rect width="${size}" height="${size}" fill="${o.brandColor}"/>` : "") +
    `<circle cx="${c}" cy="${c}" r="${f2(r)}" fill="${PANEL_PAPER.classic}"/>${mark}</svg>`;
}

/** A square swatch of one pattern on the card colour, for the designer's pattern picker. */
export function renderPatternSwatchSvg(pattern: CardPattern, brandColor: string, id: string, size = 64): string {
  const fg = readableOn(brandColor);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${brandColor}"/>${patternLayer(pattern, fg, size, size, size / 70, id)}</svg>`;
}
