import { describe, it, expect } from "vitest";
import { renderCardArtSvg, resolveStampInk, PANEL_PAPER } from "@/lib/card-art";
import { renderCardArtPng, type ArtShop } from "@/lib/wallet/strip-image";
import { CARD_PATTERNS, STAMP_LOOKS, STAMP_STYLES } from "@/lib/db/schema";

const base = { brandColor: "#3e2a20", pattern: "none", stampLook: "classic", stampStyle: "check", stamps: 3, total: 10 } as const;
const centres = (svg: string) => [...svg.matchAll(/<circle cx="([0-9.]+)" cy="([0-9.]+)" r="([0-9.]+)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));

describe("card art", () => {
  it("draws a paper panel and one stamp per slot, filling the earned ones", () => {
    const svg = renderCardArtSvg(base);
    expect(svg).toContain(`fill="${PANEL_PAPER.classic}"`);
    expect(centres(svg)).toHaveLength(10);
    expect(svg.match(/<circle[^>]*fill="#3e2a20"\/>/g)).toHaveLength(3);
  });

  it("wraps 10 stamps into two rows of five and 30 into three rows", () => {
    const ten = centres(renderCardArtSvg({ ...base, stamps: 0 }));
    expect(new Set(ten.map((c) => c.x)).size).toBe(5);
    expect(new Set(ten.map((c) => c.y)).size).toBe(2);
    const thirty = centres(renderCardArtSvg({ ...base, stamps: 0, total: 30 }));
    expect(thirty).toHaveLength(30);
    expect(new Set(thirty.map((c) => c.y)).size).toBe(3);
  });

  it("puts six or fewer stamps on one row", () => {
    const six = centres(renderCardArtSvg({ ...base, total: 6 }));
    expect(new Set(six.map((c) => c.y)).size).toBe(1);
  });

  it("rings bonus-reward slots", () => {
    const svg = renderCardArtSvg({ ...base, milestones: [5] });
    expect(centres(svg)).toHaveLength(11);
  });

  it("drops the panel in the bold look and keeps stamps legible on the card colour", () => {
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

  it("only animates in the preview", () => {
    expect(renderCardArtSvg(base)).not.toContain("<style>");
    expect(renderCardArtSvg({ ...base, animateIndex: 2 })).toContain('class="pl-stamp-new"');
  });

  it("renders every pattern, look and icon as a PNG", async () => {
    for (const pattern of CARD_PATTERNS) for (const stampLook of STAMP_LOOKS) {
      const shop: ArtShop = { brandColor: "#24506b", pattern, stampLook, stampColor: null, stampStyle: STAMP_STYLES[CARD_PATTERNS.indexOf(pattern) * 2], stampsRequired: 10, coverUrl: null, rewardTiers: [], rewardText: "Free coffee" };
      const png = await renderCardArtPng(shop, 4, { scale: 1 });
      expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
  }, 90_000);
});
