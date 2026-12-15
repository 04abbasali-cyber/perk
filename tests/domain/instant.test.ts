import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { createTestDb, fakeShop } from "../helpers/db";
import { cards, consents, events, shops, walletRegistrations } from "@/lib/db/schema";
import { confirmCardEmail, createInstantCard, finishCard, joinCard, mergeDeviceCards, pruneAbandonedCards } from "@/lib/domain/cards";
import { consentWording, instantTermsWording } from "@/lib/domain/consent";

let t: Awaited<ReturnType<typeof createTestDb>>;
let shop: string;
const details = (email: string) => ({ firstName: "Sam", email, marketingOptIn: true, marketingWording: consentWording("marketing", "Shop") });

beforeAll(async () => {
  t = await createTestDb();
  [{ id: shop }] = await t.db.insert(shops).values(fakeShop({ slug: "instant", welcomeStamps: 2 })).returning({ id: shops.id });
});
afterAll(async () => { await t.close(); });

describe("scan-to-Wallet cards", () => {
  it("start empty with the welcome stamps held, and log the terms consent", async () => {
    const card = await createInstantCard(t.db, shop, instantTermsWording("Shop"));
    expect(card).toMatchObject({ stamps: 0, pendingWelcomeStamps: 2, email: null, firstName: null });
    const c = await t.db.select().from(consents).where(eq(consents.cardId, card.id));
    expect(c).toEqual([expect.objectContaining({ kind: "terms", granted: true, wording: instantTermsWording("Shop") })]);
  });

  it("hold the stamps until the email is confirmed, then hand them over once", async () => {
    const card = await createInstantCard(t.db, shop, "terms");
    const saved = await finishCard(t.db, shop, card.id, details(" Sam@Example.com "));
    expect(saved.status).toBe("saved");
    if (saved.status !== "saved") return;
    expect(saved.card).toMatchObject({ email: "sam@example.com", firstName: "Sam", stamps: 0, emailConfirmedAt: null });

    const first = await confirmCardEmail(t.db, shop, card.id);
    expect(first.granted).toBe(2);
    expect(first.card).toMatchObject({ stamps: 2, pendingWelcomeStamps: 0 });
    expect(first.card.emailConfirmedAt).toBeInstanceOf(Date);
    const again = await confirmCardEmail(t.db, shop, card.id);
    expect(again.granted).toBe(0);
    expect(again.card.stamps).toBe(2);
    const ev = await t.db.select().from(events).where(eq(events.cardId, card.id));
    expect(ev.filter((e) => e.note === "Welcome bonus")).toHaveLength(1);
  });

  it("never take an email that already has a card", async () => {
    await joinCard(t.db, shop, { firstName: "Owner", email: "taken@example.com", marketingOptIn: false, wording: { terms: "t", marketing: "m" } });
    const card = await createInstantCard(t.db, shop, "terms");
    const r = await finishCard(t.db, shop, card.id, details("taken@example.com"));
    expect(r.status).toBe("email_taken");
    const [row] = await t.db.select().from(cards).where(eq(cards.id, card.id));
    expect(row.email).toBeNull();
  });

  it("changing the email un-confirms it", async () => {
    const card = await createInstantCard(t.db, shop, "terms");
    await finishCard(t.db, shop, card.id, details("first@example.com"));
    await confirmCardEmail(t.db, shop, card.id);
    const r = await finishCard(t.db, shop, card.id, details("second@example.com"));
    expect(r.status === "saved" && r.card.emailConfirmedAt).toBeNull();
  });

  it("prune only week-old cards nobody kept", async () => {
    const old = new Date(Date.now() - 8 * 24 * 60 * 60_000);
    const abandoned = await createInstantCard(t.db, shop, "terms", old);
    const fresh = await createInstantCard(t.db, shop, "terms");
    const kept = await createInstantCard(t.db, shop, "terms", old);
    await finishCard(t.db, shop, kept.id, details("kept@example.com"));
    await pruneAbandonedCards(t.db, shop);
    const ids = (await t.db.select({ id: cards.id }).from(cards)).map((r) => r.id);
    expect(ids).not.toContain(abandoned.id);
    expect(ids).toContain(fresh.id);
    expect(ids).toContain(kept.id);
  });

  it("prune sends no Date to the database (the production driver rejects one in raw SQL)", async () => {
    const params: unknown[] = [];
    const spy = new Proxy(t.db, {
      get: (target, key) => key === "execute"
        ? (q: SQL) => { params.push(...new PgDialect().sqlToQuery(q).params); return target.execute(q); }
        : Reflect.get(target, key),
    });
    await pruneAbandonedCards(spy, shop);
    expect(params.length).toBeGreaterThan(0);
    expect(params.some((v) => v instanceof Date)).toBe(false);
  });
});

describe("one card per phone", () => {
  const register = (device: string, cardId: string) => t.db.insert(walletRegistrations).values({ deviceLibraryId: device, cardId, pushToken: "x" });

  it("folds extra guest cards into the phone's main card and voids them", async () => {
    const [{ id: s }] = await t.db.insert(shops).values(fakeShop({ slug: "merge", stampsRequired: 4, welcomeStamps: 2 })).returning({ id: shops.id });
    const r = await joinCard(t.db, s, { firstName: "Main", email: "main@example.com", marketingOptIn: false, wording: { terms: "t", marketing: "m" } });
    if (r.status !== "created") throw new Error("expected new card");
    const guestA = await createInstantCard(t.db, s, "terms");
    const guestB = await createInstantCard(t.db, s, "terms");
    await t.db.update(cards).set({ stamps: 3 }).where(eq(cards.id, guestB.id));
    for (const c of [r.card.id, guestA.id, guestB.id]) await register("phone-1", c);

    const [m] = await mergeDeviceCards(t.db, "phone-1");
    expect(m.keeper.id).toBe(r.card.id);
    expect(m.merged.map((c) => c.id).sort()).toEqual([guestA.id, guestB.id].sort());
    // 3 stamps move over; the 2 welcome stamps still wait on the main card's email confirmation.
    expect(m.keeper).toMatchObject({ stamps: 3, pendingRewards: [], pendingWelcomeStamps: 2 });
    const gone = await t.db.select().from(cards).where(eq(cards.id, guestB.id));
    expect(gone[0]).toMatchObject({ mergedIntoId: r.card.id, stamps: 0 });
    expect(await mergeDeviceCards(t.db, "phone-1")).toEqual([]);
  });

  it("never merges two cards that both have an email", async () => {
    const [{ id: s }] = await t.db.insert(shops).values(fakeShop({ slug: "couple" })).returning({ id: shops.id });
    const a = await joinCard(t.db, s, { firstName: "A", email: "a@example.com", marketingOptIn: false, wording: { terms: "t", marketing: "m" } });
    const b = await joinCard(t.db, s, { firstName: "B", email: "b@example.com", marketingOptIn: false, wording: { terms: "t", marketing: "m" } });
    await register("phone-2", a.card.id);
    await register("phone-2", b.card.id);
    expect(await mergeDeviceCards(t.db, "phone-2")).toEqual([]);
  });

  it("keeps guest cards on different phones apart", async () => {
    const [{ id: s }] = await t.db.insert(shops).values(fakeShop({ slug: "apart" })).returning({ id: shops.id });
    const a = await createInstantCard(t.db, s, "terms");
    const b = await createInstantCard(t.db, s, "terms");
    await register("phone-3", a.id);
    await register("phone-4", b.id);
    expect(await mergeDeviceCards(t.db, "phone-3")).toEqual([]);
    expect(await mergeDeviceCards(t.db, "phone-4")).toEqual([]);
  });
});
