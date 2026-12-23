import { describe, it, expect } from "vitest";
import { nearbyLocation, nearbyText, parseCoordinates } from "@/lib/wallet/nearby";
import { buildPassJson } from "@/lib/wallet/apple";
import { buildLoyaltyClass } from "@/lib/wallet/google";
import { shopSettingsSchema } from "@/lib/validation/shop";
import type { Card, Shop } from "@/lib/db/schema";

const shop = {
  id: "11111111-1111-1111-1111-111111111111", slug: "cafe", name: "Maple & Bean", logoUrl: null, brandColor: "#3e2a20",
  stampsRequired: 10, rewardText: "Any drink", rewardTiers: [], stampStyle: "cup", pattern: "none", stampLook: "classic", stampColor: null, coverUrl: null, photoMood: "natural", stampImageUrl: null, stampMode: "barista", customerScanCooldownMin: 15,
  welcomeStamps: 2, programType: "stamps", staffPin: "123456", staffPinVersion: 1, counterQr: "printed", qrSecret: "s", googleClassId: null,
  nearbyAlerts: false, latitude: 43.6532, longitude: -79.3832, nearbyText: null,
  trialEndsAt: new Date(), billingExempt: false, stripeCustomerId: null, stripeSubscriptionId: null, subscriptionStatus: null, subscriptionPeriodEnd: null,
  subscriptionCancelAtPeriodEnd: false, pastDueSince: null, billingEmailStage: 0, createdAt: new Date(), updatedAt: new Date(),
} as Shop;
const card = { id: "card-1", shortCode: "ABCD2345", stamps: 7, pendingRewards: [], firstName: "Maya", appleAuthToken: "t" } as unknown as Card;
const opts = { appUrl: "https://x.test", passTypeId: "pass.test", teamId: "T" };

describe("nearby reminders", () => {
  it("are off by default: no locations on either wallet", () => {
    expect(nearbyLocation(shop)).toBeNull();
    expect(buildPassJson(shop, card, opts)).not.toHaveProperty("locations");
    expect(buildLoyaltyClass(shop, "ISS", "https://x.test").merchantLocations).toEqual([]);
  });

  it("add the shop location when turned on", () => {
    const on = { ...shop, nearbyAlerts: true };
    expect(buildPassJson(on, card, opts).locations).toEqual([{ latitude: 43.6532, longitude: -79.3832, relevantText: "Maple & Bean is close. 3 stamps to your free drink." }]);
    expect(buildLoyaltyClass(on, "ISS", "https://x.test").merchantLocations).toEqual([{ latitude: 43.6532, longitude: -79.3832 }]);
  });

  it("uses the owner's message, or mentions a waiting reward", () => {
    expect(nearbyText({ ...shop, nearbyText: "Croissants until 11." }, card)).toBe("Croissants until 11.");
    expect(nearbyText(shop, { ...card, pendingRewards: ["Any drink"] })).toBe("Your free drink is waiting at Maple & Bean.");
    expect(nearbyText(shop, { ...card, stamps: 9 })).toBe("Maple & Bean is close. One stamp to your free drink.");
  });

  it("parses coordinates pasted from Google Maps", () => {
    expect(parseCoordinates("43.6532, -79.3832")).toEqual({ latitude: 43.6532, longitude: -79.3832 });
    expect(parseCoordinates("49.28 -123.12")).toEqual({ latitude: 49.28, longitude: -123.12 });
    expect(parseCoordinates("Toronto")).toBeNull();
    expect(parseCoordinates("95, 10")).toBeNull();
  });

  it("settings need a location before reminders can be on", () => {
    const base = { name: "Cafe", brandColor: "#123456", stampsRequired: "10", rewardText: "Free coffee" };
    expect(shopSettingsSchema.safeParse({ ...base, nearbyAlerts: "on" }).success).toBe(false);
    const ok = shopSettingsSchema.parse({ ...base, nearbyAlerts: "on", coordinates: "43.65, -79.38", nearbyText: "" });
    expect(ok).toMatchObject({ nearbyAlerts: true, latitude: 43.65, longitude: -79.38, nearbyText: null });
    expect(shopSettingsSchema.parse(base)).toMatchObject({ nearbyAlerts: false, latitude: null, longitude: null });
  });
});
