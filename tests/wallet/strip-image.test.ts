import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { Resvg } from "@resvg/resvg-js";
import { HERO_H, HERO_W, layoutSlots, renderBadgeSvg, renderCardArtSvg, resolveStampInk, PANEL_PAPER, STRIP_H, STRIP_W } from "@/lib/card-art";
import { renderCardArtPng, type ArtShop } from "@/lib/wallet/strip-image";
import { CARD_PATTERNS, STAMP_LOOKS, STAMP_STYLES } from "@/lib/db/schema";

const base = { brandColor: "#3e2a20", pattern: "none", stampLook: "classic", stampStyle: "check", stamps: 3, total: 10 } as const;
const states = (svg: string) => [...svg.matchAll(/data-slot="(\d+)" data-state="(\w+)"/g)].map((m) => m[2]);
const strip = (total: number, look: "classic" | "floating" = "classic") => layoutSlots(total, look, STRIP_W, STRIP_H);
const rowsOf = (slots: { x: number; y: number }[]) => [...new Set(slots.map((s) => s.y.toFixed(1)))].map((y) => slots.filter((s) => s.y.toFixed(1) === y).length);

describe("card art", () => {
  it("draws a paper panel and one stamp per slot, ending on the reward", () => {
    const svg = renderCardArtSvg(base);
    expect(svg).toContain(`fill="${PANEL_PAPER.classic}"`);
    expect(states(svg)).toEqual(["on", "on", "on", "off", "off", "off", "off", "off", "off", "goal"]);
  });

  it("is Apple's strip shape unless told otherwise", () => {
    expect(renderCardArtSvg(base)).toContain('width="375" height="144"');
  });

  it("lays the strip out in one, two or three rows", () => {
    expect(rowsOf(strip(6).slots)).toEqual([6]);
    expect(rowsOf(strip(10).slots)).toEqual([5, 5]);
    expect(rowsOf(strip(13).slots)).toEqual([5, 4, 4]);
    expect(rowsOf(strip(30).slots)).toEqual([10, 10, 10]);
  });

  it("uses the height of Google's hero for bigger stamps", () => {
    const hero = layoutSlots(10, "classic", HERO_W, HERO_H);
    expect(rowsOf(hero.slots)).toEqual([4, 3, 3]);
    expect(hero.r / HERO_W).toBeGreaterThan(strip(10).r / STRIP_W);
  });

  it("keeps every stamp on the picture and off its neighbours, at any count", () => {
    for (const [W, H] of [[STRIP_W, STRIP_H], [HERO_W, HERO_H]]) for (const look of STAMP_LOOKS) for (let total = 3; total <= 30; total++) {
      const { slots, r } = layoutSlots(total, look, W, H);
      expect(slots).toHaveLength(total);
      slots.forEach((a, i) => {
        expect(Math.min(a.x - r, a.y - r, W - a.x - r, H - a.y - r), `${look} ${total}`).toBeGreaterThan(0);
        for (const b of slots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${look} ${total}`).toBeGreaterThan(r * 2);
      });
    }
  });

  it("marks bonus-reward slots like the last one", () => {
    expect(states(renderCardArtSvg({ ...base, milestones: [5] })).filter((s) => s === "goal")).toHaveLength(2);
  });

  it("puts stamps straight on the art in the bold look", () => {
    const svg = renderCardArtSvg({ ...base, stampLook: "floating" });
    expect(svg).not.toContain(PANEL_PAPER.classic);
    expect(resolveStampInk({ brandColor: "#3e2a20", stampLook: "floating", stampColor: null })).toBe("#ffffff");
  });

  it("falls back to dark ink when the card colour is too pale for the paper", () => {
    expect(resolveStampInk({ brandColor: "#f2d9a6", stampLook: "classic", stampColor: null })).toBe("#1b1b1b");
    expect(resolveStampInk({ brandColor: "#3e2a20", stampLook: "classic", stampColor: null })).toBe("#3e2a20");
    expect(resolveStampInk({ brandColor: "#3e2a20", stampLook: "classic", stampColor: "#d49a2a" })).toBe("#d49a2a");
  });

  it("draws a photo instead of the pattern and escapes its URL", () => {
    const svg = renderCardArtSvg({ ...base, pattern: "dots", coverHref: "https://x.test/a.jpg?a=1&b=2" });
    expect(svg).toContain('href="https://x.test/a.jpg?a=1&amp;b=2"');
    expect(svg).not.toContain("<pattern");
  });

  it("puts the café's own image in each stamp", () => {
    const svg = renderCardArtSvg({ ...base, stamps: 3, total: 8, stampImageHref: "https://x.test/stamp.png" });
    expect(svg.match(/href="https:\/\/x.test\/stamp.png"/g)).toHaveLength(3);
    expect(svg).toContain("<clipPath");
  });

  it("darkens or tints a photo by mood", () => {
    const photo = { ...base, coverHref: "https://x.test/a.jpg" };
    expect(renderCardArtSvg({ ...photo, stampLook: "classic", photoMood: "natural" })).not.toContain('height="144" fill="#000"');
    expect(renderCardArtSvg({ ...photo, stampLook: "classic", photoMood: "moody" })).toContain('fill="#000" fill-opacity="0.4"');
    expect(renderCardArtSvg({ ...photo, photoMood: "tinted" })).toContain(`fill="${base.brandColor}" fill-opacity="0.58"`);
  });

  it("renders a stamp image through resvg", async () => {
    const dot = await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 1 } } }).png().toBuffer();
    const svg = renderCardArtSvg({ ...base, stamps: 5, total: 10, stampImageHref: `data:image/png;base64,${dot.toString("base64")}` });
    const png = new Resvg(svg).render().asPng();
    expect(png.length).toBeGreaterThan(1000);
  });

  it("stands in for a missing logo with the café's stamp", () => {
    expect(renderBadgeSvg({ brandColor: "#3e2a20", stampStyle: "cup" })).not.toContain("<rect");
    expect(renderBadgeSvg({ brandColor: "#3e2a20", stampStyle: "cup" }, { shape: "tile" })).toContain('<rect width="100" height="100" fill="#3e2a20"/>');
  });

  it("only animates in the preview", () => {
    expect(renderCardArtSvg(base)).not.toContain("<style>");
    expect(renderCardArtSvg({ ...base, animateIndex: 2 })).toContain('class="pl-stamp-new"');
  });

  it("renders every pattern, look and icon as a PNG", async () => {
    for (const pattern of CARD_PATTERNS) for (const stampLook of STAMP_LOOKS) {
      const shop: ArtShop = { brandColor: "#24506b", pattern, stampLook, stampColor: null, photoMood: "natural" as const, stampImageUrl: null, stampStyle: STAMP_STYLES[CARD_PATTERNS.indexOf(pattern) * 2], stampsRequired: 10, coverUrl: null, rewardTiers: [], rewardText: "Free coffee" };
      const png = await renderCardArtPng(shop, 4, { scale: 1 });
      expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
  }, 90_000);
});
