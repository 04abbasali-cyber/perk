import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { createTestDb, fakeShop } from "../helpers/db";
import { shops } from "@/lib/db/schema";

vi.hoisted(() => {
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_fake";
});

let t: Awaited<ReturnType<typeof createTestDb>>;
vi.mock("@/lib/db/client", async () => ({ get db() { return t.db; } }));

import { POST } from "@/app/api/stripe/webhook/route";
import { planPriceId, stripe } from "@/lib/billing/stripe";

beforeAll(async () => { t = await createTestDb(); });
afterAll(async () => { await t.close(); });

/** What Stripe would return right now when asked for each subscription. */
const live = new Map<string, Partial<Stripe.Subscription>>();
const retrieve = vi.fn(async (id: string) =>
  ({ id, customer: "cus_1", cancel_at_period_end: false, cancel_at: null, metadata: {}, items: { data: [{ current_period_end: 1_900_000_000 }] }, ...live.get(id) }) as Stripe.Subscription,
);

beforeEach(() => {
  live.clear();
  retrieve.mockClear();
  vi.spyOn(stripe().subscriptions, "retrieve").mockImplementation(retrieve as never);
});

function deliver(type: string, object: object, secret = "whsec_fake") {
  const payload = JSON.stringify({ id: `evt_${Math.random()}`, object: "event", type, data: { object } });
  const header = stripe().webhooks.generateTestHeaderString({ payload, secret });
  return POST(new Request("http://localhost/api/stripe/webhook", { method: "POST", body: payload, headers: { "stripe-signature": header } }));
}

async function newShop(slug: string) {
  const [shop] = await t.db.insert(shops).values(fakeShop({ slug })).returning();
  return shop;
}
const reload = async (id: string) => (await t.db.select().from(shops).where(eq(shops.id, id)))[0];

describe("Stripe webhook", () => {
  it("rejects events that Stripe didn't sign", async () => {
    const res = await deliver("customer.subscription.updated", { id: "sub_x" }, "whsec_wrong");
    expect(res.status).toBe(400);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("stores what Stripe says now, not what the event carried, so late and repeated events are harmless", async () => {
    const shop = await newShop("webhook-order");
    live.set("sub_a", { status: "active", metadata: { shopId: shop.id } });

    // An old past_due event arrives after the payment went through, then arrives again.
    for (let i = 0; i < 2; i++) {
      const res = await deliver("customer.subscription.updated", { id: "sub_a", status: "past_due" });
      expect(res.status).toBe(200);
    }
    expect(await reload(shop.id)).toMatchObject({ stripeSubscriptionId: "sub_a", subscriptionStatus: "active", pastDueSince: null });
  });

  it("links the subscription from checkout to the café it was opened for", async () => {
    const shop = await newShop("webhook-checkout");
    live.set("sub_b", { status: "trialing" });
    const res = await deliver("checkout.session.completed", { id: "cs_1", client_reference_id: shop.id, subscription: "sub_b" });
    expect(res.status).toBe(200);
    expect(await reload(shop.id)).toMatchObject({ stripeSubscriptionId: "sub_b", subscriptionStatus: "trialing", stripeCustomerId: "cus_1" });
  });

  it("updates the café when a renewal fails or is paid", async () => {
    const shop = await newShop("webhook-invoice");
    const invoice = { id: "in_1", parent: { type: "subscription_details", subscription_details: { subscription: "sub_c" } } };

    live.set("sub_c", { status: "past_due", metadata: { shopId: shop.id } });
    await deliver("invoice.payment_failed", invoice);
    const failed = await reload(shop.id);
    expect(failed.subscriptionStatus).toBe("past_due");
    expect(failed.pastDueSince).toBeInstanceOf(Date);

    live.set("sub_c", { status: "active", metadata: { shopId: shop.id } });
    await deliver("invoice.paid", invoice);
    expect(await reload(shop.id)).toMatchObject({ subscriptionStatus: "active", pastDueSince: null });
  });

  it("makes the plan's price once and reuses it", async () => {
    const list = vi.spyOn(stripe().prices, "list").mockResolvedValue({ data: [] } as never);
    const create = vi.spyOn(stripe().prices, "create").mockResolvedValue({ id: "price_new" } as never);
    expect(await planPriceId()).toBe("price_new");
    expect(await planPriceId()).toBe("price_new");
    expect(list).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0]).toMatchObject({ currency: "cad", unit_amount: 5000, recurring: { interval: "month" }, lookup_key: "punchline_monthly_cad" });
  });

  it("asks Stripe to retry when saving fails", async () => {
    retrieve.mockRejectedValueOnce(new Error("network down"));
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await deliver("customer.subscription.updated", { id: "sub_d" });
    expect(res.status).toBe(500);
    errors.mockRestore();
  });
});
