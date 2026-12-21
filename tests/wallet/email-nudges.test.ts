import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestDb, fakeShop, confirmTestEmail } from "../helpers/db";
import { shops, type Shop } from "@/lib/db/schema";
import { createInstantCard, finishCard, markWelcomeNudge, stampCard } from "@/lib/domain/cards";
import { latestLine } from "@/lib/wallet/apple";
import { consentWording } from "@/lib/domain/consent";

let t: Awaited<ReturnType<typeof createTestDb>>;
let shop: Shop;
const barista = { source: "barista_scan" as const, actor: "staff" };
const T0 = new Date("2026-03-01T10:00:00Z");
const at = (s: number) => new Date(T0.getTime() + s * 1000);

beforeAll(async () => {
  t = await createTestDb();
  [shop] = await t.db.insert(shops).values(fakeShop({ slug: "nudge", welcomeStamps: 2, stampsRequired: 3, rewardText: "Free coffee" })).returning();
});
afterAll(async () => { await t.close(); });

describe("welcome nudge", () => {
  it("fires once, after the pass lands in Wallet, and changes the lock-screen line", async () => {
    const card = await createInstantCard(t.db, shop.id, "terms", at(0));
    expect(latestLine(shop, card)).toBe("Your card starts empty. First stamp with your next coffee.");
    const nudged = await markWelcomeNudge(t.db, card.id, at(5));
    expect(nudged?.updatedAt).toEqual(at(5));
    expect(latestLine(shop, nudged!)).toBe("2 free stamps waiting. Add your email to collect them.");
    expect(await markWelcomeNudge(t.db, card.id, at(6))).toBeNull();
  });

  it("goes back to plain progress on the next stamp", async () => {
    const card = await createInstantCard(t.db, shop.id, "terms", at(0));
    await markWelcomeNudge(t.db, card.id, at(5));
    const r = await stampCard(t.db, shop.id, card.id, barista, at(60));
    expect(latestLine(shop, r.card)).toBe("2 stamps to go. Next up: Free coffee.");
  });

  it("skips cards that already have an email or have no welcome stamps", async () => {
    const card = await createInstantCard(t.db, shop.id, "terms", at(0));
    await finishCard(t.db, shop.id, card.id, { firstName: "Sam", email: "sam@example.com", marketingOptIn: false, marketingWording: consentWording("marketing", "Shop") });
    expect(await markWelcomeNudge(t.db, card.id, at(5))).toBeNull();
    const [plain] = await t.db.insert(shops).values(fakeShop({ slug: "nudge-none", welcomeStamps: 0 })).returning();
    const bare = await createInstantCard(t.db, plain.id, "terms", at(0));
    expect(await markWelcomeNudge(t.db, bare.id, at(5))).toBeNull();
  });
});

describe("reward-ready nudge", () => {
  it("asks for an email when a reward lands on a card that can't redeem it", async () => {
    const card = await createInstantCard(t.db, shop.id, "terms", at(0));
    let last;
    for (let i = 0; i < 3; i++) last = await stampCard(t.db, shop.id, card.id, barista, at(100 + i * 60));
    expect(latestLine(shop, last!.card)).toBe("Free coffee is ready. Add your number to redeem it.");
    expect(latestLine(shop, { ...last!.card, email: "sam@example.com" })).toBe("Free coffee is ready. Add your number or confirm your email to redeem it.");
    await confirmTestEmail(t.db, card.id);
    expect(latestLine(shop, { ...last!.card, email: "sam@example.com", emailConfirmedAt: at(500) })).toBe("Reward ready: Free coffee. Claim it at the counter.");
  });
});
