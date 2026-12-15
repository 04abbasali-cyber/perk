import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, fakeShop } from "../helpers/db";
import { consents, events, shops } from "@/lib/db/schema";
import { joinCard, type JoinInput } from "@/lib/domain/cards";
import { consentWording } from "@/lib/domain/consent";

let t: Awaited<ReturnType<typeof createTestDb>>;
let shopA: string, shopB: string, noBonusShop: string;

const input = (over: Partial<JoinInput> = {}): JoinInput => ({
  firstName: "Ali",
  email: "ali@example.com",
  marketingOptIn: false,
  wording: { terms: consentWording("terms", "Blue Bottle"), marketing: consentWording("marketing", "Blue Bottle") },
  ...over,
});

beforeAll(async () => {
  t = await createTestDb();
  [{ id: shopA }] = await t.db.insert(shops).values(fakeShop({ slug: "a" })).returning({ id: shops.id });
  [{ id: shopB }] = await t.db.insert(shops).values(fakeShop({ slug: "b" })).returning({ id: shops.id });
  [{ id: noBonusShop }] = await t.db.insert(shops).values(fakeShop({ slug: "z", welcomeStamps: 0 })).returning({ id: shops.id });
});
afterAll(async () => { await t.close(); });

describe("joinCard", () => {
  it("creates a named card with the welcome stamps held until the email is confirmed, and logs both consents", async () => {
    const r = await joinCard(t.db, shopA, input({ email: "  Priya@Example.com ", firstName: " Priya ", birthMonth: 4, birthDay: 12, marketingOptIn: true }));
    expect(r.status).toBe("created");
    const card = r.card;
    expect(card.firstName).toBe("Priya");
    expect(card.email).toBe("priya@example.com");
    expect([card.birthMonth, card.birthDay]).toEqual([4, 12]);
    expect(card.stamps).toBe(0);
    expect(card.pendingWelcomeStamps).toBe(2);

    const evs = await t.db.select().from(events).where(eq(events.cardId, card.id));
    expect(evs.map((e) => [e.type, e.delta, e.source])).toEqual([["card_created", 0, "system"]]);

    const rows = await t.db.select().from(consents).where(eq(consents.cardId, card.id));
    const byKind = Object.fromEntries(rows.map((c) => [c.kind, c]));
    expect(byKind.terms.granted).toBe(true);
    expect(byKind.terms.wording).toContain("terms");
    expect(byKind.marketing.granted).toBe(true);
    expect(byKind.marketing.wording).toContain("offers");
  });

  it("records an unticked offers box as a refusal", async () => {
    const r = await joinCard(t.db, shopA, input({ email: "no-offers@example.com" }));
    const [m] = await t.db.select().from(consents).where(eq(consents.cardId, r.card.id)).then((rows) => rows.filter((c) => c.kind === "marketing"));
    expect(m.granted).toBe(false);
  });

  it("returns the existing card for a known email without changing it or adding consents", async () => {
    const first = await joinCard(t.db, shopA, input({ email: "dup@example.com", firstName: "Sam" }));
    const again = await joinCard(t.db, shopA, input({ email: "DUP@example.com", firstName: "Someone else", marketingOptIn: true }));
    expect(again.status).toBe("existing");
    expect(again.card.id).toBe(first.card.id);
    expect(again.card.firstName).toBe("Sam");
    expect(again.card.pendingWelcomeStamps).toBe(2); // no second welcome bonus
    const rows = await t.db.select().from(consents).where(eq(consents.cardId, first.card.id));
    expect(rows).toHaveLength(2);
  });

  it("keeps the same email separate per shop", async () => {
    const a = await joinCard(t.db, shopA, input({ email: "both@example.com" }));
    const b = await joinCard(t.db, shopB, input({ email: "both@example.com" }));
    expect(b.status).toBe("created");
    expect(b.card.id).not.toBe(a.card.id);
  });

  it("handles two simultaneous sign-ups with one email", async () => {
    const [x, y] = await Promise.all([joinCard(t.db, shopA, input({ email: "race@example.com" })), joinCard(t.db, shopA, input({ email: "race@example.com" }))]);
    expect(x.card.id).toBe(y.card.id);
    expect([x.status, y.status].sort()).toEqual(["created", "existing"]);
  });

  it("respects a shop with no welcome stamps", async () => {
    const r = await joinCard(t.db, noBonusShop, input());
    expect(r.card.stamps).toBe(0);
    const evs = await t.db.select().from(events).where(eq(events.cardId, r.card.id));
    expect(evs.map((e) => e.type)).toEqual(["card_created"]);
  });
});
