import { describe, expect, it } from "vitest";
import { initialsFor, LOOKS, presetDesign, PRESETS, SWATCHES, sameLook } from "@/lib/card-design";
import { resolveStampInk, stampSurface } from "@/lib/card-art";
import { shopSettingsSchema } from "@/lib/validation/shop";
import { contrastRatio, readableOn } from "@/lib/color";
import { isValidSlug } from "@/lib/slug";
import { onboardingSchema } from "@/lib/validation/shop";

describe("card design", () => {
  it("every swatch and preset holds readable text", () => {
    for (const hex of [...SWATCHES.map((s) => s.hex), ...Object.values(PRESETS).map((p) => p.brandColor)]) {
      expect(contrastRatio(hex, readableOn(hex)), hex).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("picks dark text on light colours", () => {
    expect(readableOn("#f5d76e")).toBe("#1b1b1b");
    expect(readableOn("#1f4d3a")).toBe("#ffffff");
  });

  it("makes initials", () => {
    expect(initialsFor("Maple & Bean")).toBe("M&B");
    expect(initialsFor("Harbour Tea Co.")).toBe("HT");
    expect(initialsFor("Blue")).toBe("B");
    expect(initialsFor("")).toBe("");
  });

  it("resolves presets without leaking the example café's name", () => {
    expect(presetDesign("moss")).toMatchObject({ name: "", stampStyle: "leaf", stampsRequired: 8 });
    expect(presetDesign("nope")).toBeNull();
    expect(presetDesign(null)).toBeNull();
  });

  it("reserves the /start route", () => {
    expect(isValidSlug("start")).toBe(false);
  });

  it("rejects a head start as big as the card", () => {
    const base = { name: "Rosewood", brandColor: "#3f5a2f", stampsRequired: 5, rewardText: "A latte", stampMode: "barista", slug: "rosewood" };
    expect(onboardingSchema.safeParse({ ...base, welcomeStamps: 5 }).success).toBe(false);
    const ok = onboardingSchema.safeParse({ ...base, welcomeStamps: 2 });
    expect(ok.success && ok.data.stampStyle).toBe("cup");
  });

  it("every ready-made look keeps its stamps visible", () => {
    for (const l of LOOKS) {
      expect(contrastRatio(resolveStampInk(l.look), stampSurface(l.look)), l.key).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(l.look.brandColor, readableOn(l.look.brandColor)), l.key).toBeGreaterThanOrEqual(4.5);
    }
    expect(new Set(LOOKS.map((l) => l.key)).size).toBe(LOOKS.length);
    expect(sameLook(LOOKS[0].look, { ...LOOKS[0].look, brandColor: LOOKS[0].look.brandColor.toUpperCase() })).toBe(true);
  });

  it("carries the look in presets and the forms", () => {
    expect(presetDesign("night")).toMatchObject({ pattern: "dots", stampLook: "floating", stampColor: "#d49a2a" });
    const base = { name: "Rosewood", brandColor: "#3f5a2f", stampsRequired: 8, rewardText: "A latte", stampMode: "barista", slug: "rosewood" };
    const ok = onboardingSchema.parse({ ...base, pattern: "gingham", stampLook: "inked", stampColor: "" });
    expect(ok).toMatchObject({ pattern: "gingham", stampLook: "inked", stampColor: null });
    expect(onboardingSchema.safeParse({ ...base, pattern: "plaid" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...base, stampColor: "red" }).success).toBe(false);
    const settings = shopSettingsSchema.parse({ ...base, customerScanCooldownMin: "15", stampColor: "#D49A2A", coverUrl: "", photoMood: "moody" });
    expect(settings).toMatchObject({ stampColor: "#d49a2a", coverUrl: null, pattern: "none", photoMood: "moody" });
    // Not posted at all: left as it is.
    expect(shopSettingsSchema.parse({ ...base, customerScanCooldownMin: "15" }).coverUrl).toBeUndefined();
    expect(onboardingSchema.safeParse({ ...base, stampImageUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...base, photoMood: "neon" }).success).toBe(false);
  });
});
