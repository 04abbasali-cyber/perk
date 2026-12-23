import Stripe from "stripe";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@/lib/db/client";
import { shops, type Shop } from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import { PRODUCT_NAME } from "@/lib/site";
import { billingState, checkoutTrialEnd, PRICE_CENTS } from "./state";

let client: Stripe | null = null;

/** True once a Stripe key is set. Until then nobody is asked to pay and nobody is paused. */
export function billingEnabled(env = getEnv()): boolean {
  return !!env.STRIPE_SECRET_KEY;
}

export function stripe(): Stripe {
  const key = getEnv().STRIPE_SECRET_KEY;
  if (!key) throw new Error("Billing isn't switched on: STRIPE_SECRET_KEY is not set.");
  client ??= new Stripe(key, { appInfo: { name: PRODUCT_NAME } });
  return client;
}

export function shopBillingState(shop: Shop, now = new Date()) {
  return billingState(shop, now, billingEnabled());
}

function appUrl(): string {
  return getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
}

/** The plan's price is found by this key, in test mode and live mode alike, and made the first time it's needed. */
const PRICE_LOOKUP_KEY = "punchline_monthly_cad";
let cachedPriceId: string | null = null;

/** The monthly plan's price: STRIPE_PRICE_ID if set, else the one with our lookup key, made once if missing. */
export async function planPriceId(): Promise<string> {
  const configured = getEnv().STRIPE_PRICE_ID;
  if (configured) return configured;
  if (cachedPriceId) return cachedPriceId;
  const found = await stripe().prices.list({ lookup_keys: [PRICE_LOOKUP_KEY], active: true, limit: 1 });
  let price: Stripe.Price | undefined = found.data[0];
  const matches = price && price.currency === "cad" && price.unit_amount === PRICE_CENTS && price.recurring?.interval === "month";
  if (!matches) {
    // One product, one price, rather than a new product for every checkout. A changed price takes the key over.
    price = await stripe().prices.create(
      {
        currency: "cad",
        unit_amount: PRICE_CENTS,
        recurring: { interval: "month" },
        lookup_key: PRICE_LOOKUP_KEY,
        transfer_lookup_key: true,
        product_data: { name: `${PRODUCT_NAME} monthly plan` },
      },
      { idempotencyKey: `price-${PRICE_LOOKUP_KEY}-${PRICE_CENTS}` },
    );
  }
  cachedPriceId = price!.id;
  return cachedPriceId;
}

/** Checkout links made within the same 10 minutes are one operation: a double click reopens the same page. */
const CHECKOUT_WINDOW_MS = 10 * 60_000;

/** Stripe-hosted page where the café enters a card. The first charge lands when the free pilot ends. */
export async function createCheckoutUrl(shop: Shop, ownerEmail: string, now = new Date()): Promise<string> {
  const price = await planPriceId();
  // Everything sent must be identical for a retried key, so the time used is the start of the window.
  const windowStart = new Date(Math.floor(now.getTime() / CHECKOUT_WINDOW_MS) * CHECKOUT_WINDOW_MS);
  const params = checkoutParams(shop, ownerEmail, price, windowStart);
  const key = `checkout-${shop.id}-${windowStart.getTime()}-${shop.stripeCustomerId ?? "new"}`;
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe().checkout.sessions.create(params, { idempotencyKey: key });
  } catch (e) {
    // The price or the café's details changed inside the window: make a fresh page instead.
    if (!(e instanceof Stripe.errors.StripeIdempotencyError)) throw e;
    session = await stripe().checkout.sessions.create(checkoutParams(shop, ownerEmail, price, now));
  }
  if (!session.url) throw new Error("Stripe didn't return a checkout link.");
  return session.url;
}

function checkoutParams(shop: Shop, ownerEmail: string, price: string, now: Date): Stripe.Checkout.SessionCreateParams {
  const trialEnd = checkoutTrialEnd(shop.trialEndsAt, now);
  return {
    mode: "subscription",
    ui_mode: "hosted_page",
    line_items: [{ price, quantity: 1 }],
    ...(shop.stripeCustomerId ? { customer: shop.stripeCustomerId } : { customer_email: ownerEmail }),
    client_reference_id: shop.id,
    metadata: { shopId: shop.id },
    subscription_data: {
      metadata: { shopId: shop.id, shopSlug: shop.slug },
      description: `${PRODUCT_NAME} for ${shop.name}`,
      billing_mode: { type: "flexible" },
      ...(trialEnd ? { trial_end: trialEnd } : {}),
    },
    payment_method_collection: "always",
    allow_promotion_codes: true,
    success_url: `${appUrl()}/dashboard/billing?session={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/dashboard/billing`,
  };
}

/** Stripe's own page for changing the card, seeing invoices and cancelling. */
export async function createPortalUrl(shop: Shop): Promise<string> {
  if (!shop.stripeCustomerId) throw new Error("This café has no Stripe customer yet.");
  const session = await stripe().billingPortal.sessions.create({ customer: shop.stripeCustomerId, return_url: `${appUrl()}/dashboard/billing` });
  return session.url;
}

/** Latest end of the subscription's billing period (it lives on the items in current API versions). */
function periodEnd(sub: Stripe.Subscription): Date | null {
  const ends = sub.items.data.map((i) => i.current_period_end).filter((n): n is number => typeof n === "number");
  return ends.length ? new Date(Math.max(...ends) * 1000) : null;
}

/** Copy a subscription's state onto the shop it belongs to. */
export async function applySubscription(db: DbOrTx, shopId: string, sub: Stripe.Subscription, now = new Date()): Promise<Shop | null> {
  const [current] = await db.select().from(shops).where(eq(shops.id, shopId));
  if (!current) return null;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  // The metadata names this café, but it already pays through a different Stripe customer: don't mix them up.
  if (current.stripeCustomerId && current.stripeCustomerId !== customer) {
    console.warn(`[billing] subscription ${sub.id} is for another customer than shop ${shopId}'s; ignored`);
    return current;
  }
  // A café that subscribed again: an old, ended subscription's late events must not overwrite the new one.
  if (current.stripeSubscriptionId && current.stripeSubscriptionId !== sub.id && sub.status === "canceled") return current;
  const failing = sub.status === "past_due" || sub.status === "unpaid";
  const paying = sub.status === "active" || sub.status === "trialing";
  const [shop] = await db
    .update(shops)
    .set({
      stripeCustomerId: customer,
      stripeSubscriptionId: sub.id,
      subscriptionStatus: sub.status,
      subscriptionPeriodEnd: periodEnd(sub),
      subscriptionCancelAtPeriodEnd: sub.cancel_at_period_end || !!sub.cancel_at,
      pastDueSince: failing ? (current.pastDueSince ?? now) : null,
      // Paying again: a later failure or cancellation should send its emails afresh.
      ...(paying ? { billingEmailStage: 0 } : {}),
      // updated_at is left alone on purpose: it versions the card art in Google Wallet.
    })
    .where(eq(shops.id, shopId))
    .returning();
  return shop ?? null;
}

/** Find the shop a subscription belongs to: by the id we put in its metadata, else by customer. */
export async function shopIdForSubscription(db: DbOrTx, sub: Stripe.Subscription): Promise<string | null> {
  const fromMeta = sub.metadata?.shopId;
  if (fromMeta) return fromMeta;
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const [row] = await db.select({ id: shops.id }).from(shops).where(eq(shops.stripeCustomerId, customer));
  return row?.id ?? null;
}

/** Fetch the subscription fresh from Stripe (events can arrive out of order) and store it. */
export async function syncSubscription(db: DbOrTx, subscriptionId: string, shopIdHint?: string | null): Promise<Shop | null> {
  const sub = await stripe().subscriptions.retrieve(subscriptionId);
  const shopId = shopIdHint ?? (await shopIdForSubscription(db, sub));
  if (!shopId) {
    console.warn(`[billing] no shop for subscription ${subscriptionId}`);
    return null;
  }
  return applySubscription(db, shopId, sub);
}

/** Back from checkout: store the result straight away rather than waiting for the webhook. */
export async function syncCheckoutSession(db: DbOrTx, shop: Shop, sessionId: string): Promise<Shop | null> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== shop.id) return null;
  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!subId) return null;
  return syncSubscription(db, subId, shop.id);
}

export function isStripeConfiguredForWebhooks(env = getEnv()): boolean {
  return !!env.STRIPE_SECRET_KEY && !!env.STRIPE_WEBHOOK_SECRET;
}

export { billingState };
