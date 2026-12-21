import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, fakeShop } from "../helpers/db";
import { cards, events, shops } from "@/lib/db/schema";
import { confirmCardEmail, confirmCardPhone, createInstantCard, finishCard, foldGuestInto, redeemReward, searchCardsByName } from "@/lib/domain/cards";
import { canRedeem, phoneShare, welcomeWaiting } from "@/lib/domain/identity";
import { EmailRequired } from "@/lib/domain/errors";
import { consentWording } from "@/lib/domain/consent";

let t: Awaited<ReturnType<typeof createTestDb>>;
let shop: string;
const details = (email: string) => ({ firstName: "Sam", email, marketingOptIn: false, marketingWording: consentWording("marketing", "Shop") });

beforeAll(async () => {
  t = await createTestDb();
  [{ id: shop }] = await t.db.insert(shops).values(fakeShop({ slug: "phones", welcomeStamps: 2, stampsRequired: 3 })).returning({ id: shops.id });
});
afterAll(async () => { await t.close(); });

describe("welcome stamps split between number and email", () => {
  it("phone gets the bigger half", () => {
    expect([0, 1, 2, 3, 4].map(phoneShare)).toEqual([0, 1, 1, 2, 2]);
  });

  it("splits when phones are on, and holds everything for email when they're off", async () => {
    const on = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    expect(on).toMatchObject({ pendingPhoneStamps: 1, pendingWelcomeStamps: 1, stamps: 0 });
    expect(welcomeWaiting(on)).toEqual({ n: 2, ask: "both" });
    const off = await createInstantCard(t.db, shop, "terms");
    expect(off).toMatchObject({ pendingPhoneStamps: 0, pendingWelcomeStamps: 2 });
    expect(welcomeWaiting(off)).toEqual({ n: 2, ask: "email" });
  });

  it("a confirmed number hands over its stamp once, and the email still earns the other", async () => {
    const card = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    const r = await confirmCardPhone(t.db, shop, card.id, "+16135550101");
    expect(r.status).toBe("saved");
    if (r.status !== "saved") return;
    expect(r.granted).toBe(1);
    expect(r.card).toMatchObject({ phone: "+16135550101", stamps: 1, pendingPhoneStamps: 0, pendingWelcomeStamps: 1 });
    expect(r.card.phoneConfirmedAt).toBeInstanceOf(Date);
    expect(welcomeWaiting(r.card)).toEqual({ n: 1, ask: "email" });

    const again = await confirmCardPhone(t.db, shop, card.id, "+16135550101");
    expect(again.status === "saved" && again.granted).toBe(0);

    await finishCard(t.db, shop, card.id, details("split@example.com"));
    const e = await confirmCardEmail(t.db, shop, card.id);
    expect(e.granted).toBe(1);
    expect(e.card.stamps).toBe(2);
    const ev = await t.db.select().from(events).where(eq(events.cardId, card.id));
    expect(ev.map((x) => x.note).filter((n) => n?.startsWith("Welcome bonus")).sort()).toEqual(["Welcome bonus", "Welcome bonus (phone)"]);
  });

  it("refuses a number another card already has", async () => {
    const a = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    await confirmCardPhone(t.db, shop, a.id, "+16135550102");
    const b = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    const r = await confirmCardPhone(t.db, shop, b.id, "+16135550102");
    expect(r.status).toBe("phone_taken");
    expect(r.status === "phone_taken" && r.other.id).toBe(a.id);
    const [row] = await t.db.select().from(cards).where(eq(cards.id, b.id));
    expect(row).toMatchObject({ phone: null, stamps: 0, pendingPhoneStamps: 1 });
  });
});

describe("a confirmed number is enough to redeem", () => {
  it("locks rewards until a number or a confirmed email is on the card", async () => {
    const card = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    await t.db.update(cards).set({ pendingRewards: ["Free coffee"] }).where(eq(cards.id, card.id));
    expect(canRedeem({ email: null, emailConfirmedAt: null, phone: null })).toBe(false);
    await expect(redeemReward(t.db, shop, card.id, { source: "barista_scan" })).rejects.toBeInstanceOf(EmailRequired);
    await confirmCardPhone(t.db, shop, card.id, "+16135550103");
    const r = await redeemReward(t.db, shop, card.id, { source: "barista_scan" });
    expect(r.redeemed).toBe("Free coffee");
  });
});

describe("new phone, same number", () => {
  it("folds the fresh guest card into the card that owns the number", async () => {
    const owner = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    await confirmCardPhone(t.db, shop, owner.id, "+16135550104");
    const guest = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    await t.db.update(cards).set({ stamps: 1 }).where(eq(cards.id, guest.id));
    const r = await foldGuestInto(t.db, shop, guest.id, owner.id);
    expect(r?.keeper.id).toBe(owner.id);
    expect(r?.keeper.stamps).toBe(2);
    expect(r?.gone).toMatchObject({ mergedIntoId: owner.id, stamps: 0, pendingPhoneStamps: 0 });
    // A claimed card is never folded.
    expect(await foldGuestInto(t.db, shop, owner.id, guest.id)).toBeNull();
  });
});

describe("staff search", () => {
  it("finds a card by the last digits of its number", async () => {
    const card = await createInstantCard(t.db, shop, "terms", new Date(), { phones: true });
    await confirmCardPhone(t.db, shop, card.id, "+14165559876");
    expect((await searchCardsByName(t.db, shop, "9876")).map((c) => c.id)).toEqual([card.id]);
    expect((await searchCardsByName(t.db, shop, "(416) 555-9876")).map((c) => c.id)).toEqual([card.id]);
    expect(await searchCardsByName(t.db, shop, "987")).toEqual([]);
  });
});
