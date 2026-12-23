import type Stripe from "stripe";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { stripe, syncSubscription } from "@/lib/billing/stripe";

const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

/**
 * Stripe tells us when a café subscribes, renews, fails a payment or cancels. Point a webhook endpoint at
 * /api/stripe/webhook and set STRIPE_WEBHOOK_SECRET to its signing secret.
 */
export async function POST(req: Request): Promise<Response> {
  const env = getEnv();
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) return new Response("Billing is not configured", { status: 503 });
  const signature = req.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (e) {
    console.warn("[billing] webhook signature check failed", (e as Error).message);
    return new Response("Bad signature", { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      if (subId) await syncSubscription(db, subId, session.client_reference_id);
    } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
      const sub = event.data.object as Stripe.Subscription;
      await syncSubscription(db, sub.id);
    } else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
      // The subscription owns the status: fetch it fresh rather than reading it off the invoice.
      const invoice = event.data.object as Stripe.Invoice;
      const ref = invoice.parent?.subscription_details?.subscription;
      const subId = typeof ref === "string" ? ref : ref?.id;
      if (subId) await syncSubscription(db, subId);
    }
  } catch (e) {
    // A non-2xx makes Stripe retry later, which is what we want for a database or network hiccup.
    console.error(`[billing] handling ${event.type} failed`, e);
    return new Response("Handler failed", { status: 500 });
  }
  return Response.json({ received: true });
}
