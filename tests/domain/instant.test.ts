import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, fakeShop } from "../helpers/db";
import { cards, consents, events, shops } from "@/lib/db/schema";
import { confirmCardEmail, createInstantCard, finishCard, joinCard, pruneAbandonedCards } from "@/lib/domain/cards";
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
});
