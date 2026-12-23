import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { createTestDb, fakeShop } from "../helpers/db";
import { owners, shopOwners, shops } from "@/lib/db/schema";
import { sendBillingReminders, STAGE } from "@/lib/billing/reminders";
import { applySubscription } from "@/lib/billing/stripe";
import type { Db } from "@/lib/db/client";

const DAY = 86_400_000;
let t: { db: Db; close: () => Promise<void> };

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(() => t.close());

async function shopWithOwner(slug: string, trialEndsAt: Date, extra: Partial<typeof shops.$inferInsert> = {}) {
  const [shop] = await t.db.insert(shops).values(fakeShop({ slug, trialEndsAt, ...extra })).returning();
  const [owner] = await t.db.insert(owners).values({ email: `${slug}@example.com` }).returning();
  await t.db.insert(shopOwners).values({ shopId: shop.id, ownerId: owner.id });
  return shop;
}

describe("new shops", () => {
  it("start a 30-day pilot and aren't exempt", async () => {
    const [shop] = await t.db.insert(shops).values(fakeShop({ slug: "fresh" })).returning();
    const days = (shop.trialEndsAt.getTime() - Date.now()) / DAY;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThan(30.1);
    expect(shop.billingExempt).toBe(false);
  });
});

describe("sendBillingReminders", () => {
  it("emails each owner once per stage and does nothing while billing is off", async () => {
    const now = new Date();
    const ending = await shopWithOwner("ending", new Date(now.getTime() + 5 * DAY));
    const exempt = await shopWithOwner("friends", new Date(now.getTime() - 40 * DAY), { billingExempt: true });
    const paying = await shopWithOwner("paying", new Date(now.getTime() - 40 * DAY), { subscriptionStatus: "active" });

    const sent: { to: string; subject: string }[] = [];
    const send = async (to: string, c: { subject: string }) => void sent.push({ to, subject: c.subject });

    expect(await sendBillingReminders(t.db, send, now, false)).toEqual({ sent: 0 });

    await sendBillingReminders(t.db, send, now, true);
    expect(sent).toEqual([{ to: "ending@example.com", subject: "A week left on your Blue Bottle pilot" }]);
    await sendBillingReminders(t.db, send, now, true);
    expect(sent).toHaveLength(1);

    const stage = async (id: string) => (await t.db.select({ s: shops.billingEmailStage }).from(shops).where(eq(shops.id, id)))[0].s;
    expect(await stage(ending.id)).toBe(STAGE.weekLeft);
    expect(await stage(exempt.id)).toBe(STAGE.none);
    expect(await stage(paying.id)).toBe(STAGE.none);
  });

  it("leaves the stage alone when sending fails, so it retries tomorrow", async () => {
    const now = new Date();
    const shop = await shopWithOwner("flaky", new Date(now.getTime() - 20 * DAY));
    await sendBillingReminders(t.db, async () => { throw new Error("smtp down"); }, now, true);
    const [row] = await t.db.select().from(shops).where(eq(shops.id, shop.id));
    expect(row.billingEmailStage).toBe(STAGE.none);
  });
});

describe("applySubscription", () => {
  const sub = (o: Partial<Stripe.Subscription>): Stripe.Subscription =>
    ({ id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: false, cancel_at: null, metadata: {}, items: { data: [{ current_period_end: 1_900_000_000 }] }, ...o }) as unknown as Stripe.Subscription;

  it("records the plan, marks when a payment first failed, and clears it once paid", async () => {
    const shop = await shopWithOwner("subbed", new Date(), { billingEmailStage: STAGE.grace });
    const t0 = new Date("2027-02-01T00:00:00Z");

    let row = (await applySubscription(t.db, shop.id, sub({ status: "past_due" }), t0))!;
    expect(row).toMatchObject({ stripeCustomerId: "cus_1", stripeSubscriptionId: "sub_1", subscriptionStatus: "past_due", pastDueSince: t0 });
    row = (await applySubscription(t.db, shop.id, sub({ status: "past_due" }), new Date(t0.getTime() + DAY)))!;
    expect(row.pastDueSince).toEqual(t0);

    row = (await applySubscription(t.db, shop.id, sub({ status: "active" })))!;
    expect(row).toMatchObject({ subscriptionStatus: "active", pastDueSince: null, billingEmailStage: STAGE.none, subscriptionPeriodEnd: new Date(1_900_000_000_000) });
  });

  it("ignores late events from an old subscription after the café subscribed again", async () => {
    const shop = await shopWithOwner("again", new Date());
    await applySubscription(t.db, shop.id, sub({ id: "sub_new", status: "active" }));
    const row = await applySubscription(t.db, shop.id, sub({ id: "sub_old", status: "canceled" }));
    expect(row).toMatchObject({ stripeSubscriptionId: "sub_new", subscriptionStatus: "active" });
  });

  it("ignores a subscription for another Stripe customer, and repeating an event changes nothing", async () => {
    const shop = await shopWithOwner("mine", new Date());
    const first = await applySubscription(t.db, shop.id, sub({ id: "sub_mine", customer: "cus_mine" }));
    expect(await applySubscription(t.db, shop.id, sub({ id: "sub_mine", customer: "cus_mine" }))).toEqual(first);
    const row = await applySubscription(t.db, shop.id, sub({ id: "sub_theirs", customer: "cus_theirs", status: "past_due" }));
    expect(row).toMatchObject({ stripeCustomerId: "cus_mine", stripeSubscriptionId: "sub_mine", subscriptionStatus: "active", pastDueSince: null });
  });
});
