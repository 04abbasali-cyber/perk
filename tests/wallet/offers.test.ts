import { describe, expect, it } from "vitest";
import { buildPassJson } from "@/lib/wallet/apple";
import { buildLoyaltyObject, offerMessage, withoutOldOffers } from "@/lib/wallet/google";
import type { Card, Shop } from "@/lib/db/schema";

const shop = { id: "s1", slug: "cafe", name: "Café", brandColor: "#c96a2b", stampsRequired: 10, rewardText: "Free coffee", rewardTiers: [], stampStyle: "check", logoUrl: null } as unknown as Shop;
const card = { id: "11111111-2222-3333-4444-555555555555", shortCode: "ABCD2345", stamps: 3, pendingRewards: [], appleAuthToken: "tok", offersOptIn: true } as unknown as Card;
const opts = { appUrl: "https://perk.app", passTypeId: "p", teamId: "T" };
const offer = { id: "o1", text: "Double stamps", endsOn: "2026-12-26" };
const back = (c: Card, o: typeof offer | null) => buildPassJson(shop, c, { ...opts, offer: o }).storeCard.backFields.filter((f) => f.key.startsWith("offer"));

describe("offers on an Apple pass", () => {
  it("alerts for a new offer, and goes back to none without an alert", () => {
    expect(back(card, offer)[0]).toEqual({ key: "offer", label: "Offer", value: "Double stamps until Sat 26 Dec.", changeMessage: "%@" });
    expect(back(card, null)[0]).toEqual({ key: "offer", label: "Offer", value: "No offer right now." });
    expect(back(card, null)[1].value).toMatch(/#offers$/);
  });
  it("shows nothing to a customer who hasn't turned offers on", () => {
    expect(back({ ...card, offersOptIn: false }, null)).toEqual([]);
  });
});

describe("offers on a Google pass", () => {
  it("shows the offer and the way to turn offers off", () => {
    const o = buildLoyaltyObject(shop, card, "ISS", "https://perk.app", offer);
    expect(o.textModulesData[0]).toEqual({ id: "offer", header: "Offer", body: "Double stamps until Sat 26 Dec." });
    expect(o.linksModuleData.uris.map((u) => u.description)).toEqual(["Open my card", "Turn offers off"]);
    expect(offerMessage(shop, offer)).toEqual({ id: "offer-o1", header: "Offer from Café", body: "Double stamps until Sat 26 Dec." });
  });
  it("drops messages from offers that are over, and leaves the rest alone", () => {
    const messages = [{ id: "welcome" }, { id: "offer-o0" }, { id: "offer-o1" }];
    expect(withoutOldOffers(messages, "o1")).toEqual([{ id: "welcome" }, { id: "offer-o1" }]);
    expect(withoutOldOffers(messages, null)).toEqual([{ id: "welcome" }]);
    expect(withoutOldOffers([{ id: "welcome" }], null)).toBeNull();
    expect(withoutOldOffers(undefined, null)).toBeNull();
  });
});
