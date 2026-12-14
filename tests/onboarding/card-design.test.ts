import { describe, expect, it } from "vitest";
import { initialsFor, presetDesign, PRESETS, SWATCHES } from "@/lib/card-design";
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
    expect(presetDesign("moss")).toMatchObject({ name: "", stampStyle: "heart", stampsRequired: 8 });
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
});
