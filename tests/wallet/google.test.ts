import { describe, it, expect } from "vitest";
import { generateKeyPair, exportPKCS8, jwtVerify } from "jose";
import { buildLoyaltyClass, buildLoyaltyObject, buildSaveJwt, emailPrompt, lockedRewardMessage } from "@/lib/wallet/google";
import type { Card, Shop } from "@/lib/db/schema";

const shop = { id: "shop-1", slug: "cafe", name: "Café", brandColor: "#c96a2b", stampsRequired: 10, rewardText: "Free coffee", rewardTiers: [], stampStyle: "check", logoUrl: null } as unknown as Shop;
const card = { id: "card-1", shortCode: "ABCD2345", stamps: 3, pendingRewards: ["Free coffee"], email: "a@b.c", emailConfirmedAt: new Date(), pendingWelcomeStamps: 0 } as Card;

describe("google wallet builders", () => {
  it("class", () => {
    const c = buildLoyaltyClass(shop, "3388000000000000000", "https://perk.app");
    expect(c.id).toBe("3388000000000000000.shop-1");
    expect(c.programName).toBe("Café");
    expect(c.programLogo.sourceUri.uri).toMatch(/^https:\/\/perk\.app\/cafe\/logo\?v=\d+-r\d+$/);
    expect(c.hexBackgroundColor).toBe("#c96a2b");
    const rows = c.classTemplateInfo.cardTemplateOverride.cardRowTemplateInfos;
    expect(rows).toHaveLength(2);
    // Every slot on the front has to exist on the card itself, or Google leaves a hole.
    const ids = [...JSON.stringify(rows).matchAll(/textModulesData\['(\w+)'\]/g)].map((m) => m[1]);
    const have = buildLoyaltyObject(shop, card, "ISS", "https://perk.app").textModulesData.map((t) => t.id);
    expect(ids).toEqual(["stamps", "togo", "ready", "reward"]);
    for (const id of ids) expect(have).toContain(id);
  });
  it("object", () => {
    const o = buildLoyaltyObject(shop, card, "ISS", "https://perk.app");
    expect(o.id).toBe("ISS.card-1");
    expect(o.classId).toBe("ISS.shop-1");
    expect(o.loyaltyPoints.balance.string).toBe("3 / 10");
    expect(o.secondaryLoyaltyPoints.balance.int).toBe(1);
    expect(o.textModulesData).toEqual([
      { id: "ready", header: "Ready to redeem", body: "Free coffee" },
      { id: "stamps", header: "Stamps", body: "3 / 10" },
      { id: "togo", header: "To go", body: "7 stamps" },
      { id: "reward", header: "Reward", body: "Free coffee" },
      { id: "how", header: "How it works", body: "10 stamps: Free coffee. Show this card at the counter." },
    ]);
    expect(o.barcode).toMatchObject({ type: "QR_CODE", alternateText: "ABCD2345" });
    expect(o.barcode.value).toMatch(/^PL1\.ABCD2345\./);
    expect(o.accountName).toBe("Member");
    expect(buildLoyaltyObject(shop, { ...card, firstName: "Ali" }, "ISS", "https://perk.app").accountName).toBe("Ali");
    expect(o.linksModuleData.uris[0].uri).toMatch(/^https:\/\/perk.app\/cafe\/card\/card-1\?k=[\w-]+$/);
    expect(o.linksModuleData.uris[0].description).toBe("Open my card");
  });
  it("asks for an email first in the pass details, and notifies once per locked reward", () => {
    const guest = { ...card, email: null, emailConfirmedAt: null, pendingRewards: [], pendingWelcomeStamps: 2 } as Card;
    const g = buildLoyaltyObject(shop, guest, "ISS", "https://perk.app");
    expect(g.textModulesData[0]).toEqual({ id: "email", header: "2 free stamps waiting", body: "Add your email to collect them." });
    expect(g.linksModuleData.uris[0].description).toBe("Add my details");
    expect(lockedRewardMessage(guest)).toBeNull();
    const locked = { ...guest, pendingRewards: ["Free coffee"] } as Card;
    expect(emailPrompt(locked)).toEqual({ header: "Unlock your reward", body: "Free coffee is ready. Add your number to redeem it." });
    expect(lockedRewardMessage(locked)).toMatchObject({ id: "locked-1", header: "Free coffee is ready" });
    expect(lockedRewardMessage({ ...locked, email: "a@b.c" } as Card)?.body).toMatch(/^Add your number or confirm your email/);
    expect(lockedRewardMessage({ ...locked, email: "a@b.c", emailConfirmedAt: new Date() } as Card)).toBeNull();
  });
  it("save JWT verifies and carries the object", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
    const pem = await exportPKCS8(privateKey);
    const o = buildLoyaltyObject(shop, card, "ISS", "https://perk.app");
    const jwt = await buildSaveJwt(o, null, "sa@proj.iam.gserviceaccount.com", pem, ["https://perk.app"]);
    const { payload } = await jwtVerify(jwt, publicKey, { audience: "google", issuer: "sa@proj.iam.gserviceaccount.com" });
    expect(payload.typ).toBe("savetowallet");
    expect((payload.payload as { loyaltyObjects: { id: string }[] }).loyaltyObjects[0].id).toBe("ISS.card-1");
  });
});
