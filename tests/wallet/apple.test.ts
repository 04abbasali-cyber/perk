import { describe, it, expect } from "vitest";
import { buildPassJson, hexToRgb } from "@/lib/wallet/apple";
import type { Card, Shop } from "@/lib/db/schema";

const shop = { id: "s1", slug: "cafe", name: "Café", brandColor: "#c96a2b", stampsRequired: 10, rewardText: "Free coffee", rewardTiers: [], stampStyle: "check", logoUrl: null } as unknown as Shop;
const card = { id: "11111111-2222-3333-4444-555555555555", shortCode: "ABCD2345", stamps: 3, pendingRewards: [], appleAuthToken: "tok123" } as unknown as Card;
const opts = { appUrl: "https://perk.app", passTypeId: "pass.app.perk.card", teamId: "TEAM1" };

describe("buildPassJson", () => {
  it("builds a storeCard with stamps, barcode and web service", () => {
    const p = buildPassJson(shop, card, opts);
    expect(p.serialNumber).toBe(card.id);
    expect(p.webServiceURL).toBe("https://perk.app/api/wallet/apple");
    expect(p.authenticationToken).toBe("tok123");
    expect(p.barcodes[0]).toMatchObject({ format: "PKBarcodeFormatQR", altText: "ABCD2345" });
    expect(p.barcodes[0].message).toMatch(/^PL1\.ABCD2345\.[A-Za-z0-9_-]{16}$/);
    expect(p.storeCard.headerFields[0].value).toBe("3/10");
    expect(p.storeCard.primaryFields).toEqual([]);
    expect(p.storeCard.secondaryFields).toEqual([{ key: "reward", label: "REWARD", value: "Free coffee" }]);
    expect(p.storeCard.auxiliaryFields).toEqual([{ key: "togo", label: "TO GO", value: "7 stamps", textAlignment: "PKTextAlignmentRight" }]);
    expect(p.logoText).toBe("Café");
    expect(p.backgroundColor).toBe("rgb(201,106,43)");
    expect(p.storeCard.backFields.find((f) => f.key === "link")?.value).toMatch(new RegExp(`^https://perk.app/cafe/card/${card.id}\\?k=[\\w-]+$`));
  });
  it("puts a ready reward in the header, where it shows even in a stack of passes", () => {
    const p = buildPassJson(shop, { ...card, pendingRewards: ["Free coffee", "Free coffee"] }, opts);
    expect(p.storeCard.headerFields).toEqual([{ key: "stamps", label: "REWARD", value: "Ready" }]);
    expect(p.storeCard.secondaryFields[0]).toMatchObject({ key: "ready", value: "Free coffee ×2" });
    expect(p.storeCard.auxiliaryFields[0]).toMatchObject({ key: "count", label: "STAMPS", value: "3/10" });
    const tiered = buildPassJson({ ...shop, rewardTiers: [{ stamps: 5, reward: "Free coffee" }], rewardText: "Free gelato" }, { ...card, pendingRewards: ["Free coffee", "Free gelato"] }, opts);
    expect(tiered.storeCard.secondaryFields[0].value).toBe("Free coffee · Free gelato");
    expect(tiered.storeCard.backFields.find((f) => f.key === "how")?.value).toContain("5 stamps: Free coffee · 10 stamps: Free gelato");
  });
  it("counts down to the next reward on a card with bonus rewards", () => {
    const tiered = { ...shop, rewardTiers: [{ stamps: 5, reward: "Free coffee" }], rewardText: "Free gelato" };
    const early = buildPassJson(tiered, { ...card, stamps: 4 }, opts).storeCard;
    expect([early.secondaryFields[0], early.auxiliaryFields[0].value]).toEqual([{ key: "reward", label: "NEXT REWARD", value: "Free coffee" }, "1 stamp"]);
    const late = buildPassJson(tiered, { ...card, stamps: 6 }, opts).storeCard;
    expect([late.secondaryFields[0].value, late.auxiliaryFields[0].value]).toEqual(["Free gelato", "4 stamps"]);
  });
  it("keeps the member's name in the details, only when there is one", () => {
    const name = (c: Card) => buildPassJson(shop, c, opts).storeCard.backFields.find((f) => f.key === "name");
    expect(name(card)).toBeUndefined();
    expect(name({ ...card, firstName: "Ali" })).toEqual({ key: "name", label: "Member", value: "Ali" });
  });
  it("drops the printed name when the logo already spells it out", () => {
    expect(buildPassJson(shop, card, { ...opts, wordmark: true })).not.toHaveProperty("logoText");
  });
  it("hexToRgb falls back on bad input", () => {
    expect(hexToRgb("nope")).toBe("rgb(31,31,31)");
  });
});
