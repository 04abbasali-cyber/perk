import type { Shop } from "@/lib/db/schema";

export const TRIAL_DAYS = 30;
export const GRACE_DAYS = 7;
export const PRICE_CENTS = 5000;
export const PRICE_LABEL = "CA$50";

const DAY = 86_400_000;

/** Stripe statuses that mean the café has a working payment method on file. */
const PAYING = new Set(["active", "trialing"]);
/** A renewal failed; Stripe keeps retrying. */
const FAILING = new Set(["past_due", "unpaid"]);

export type BillingShop = Pick<
  Shop,
  "billingExempt" | "trialEndsAt" | "subscriptionStatus" | "subscriptionPeriodEnd" | "subscriptionCancelAtPeriodEnd" | "pastDueSince"
>;

export type PauseReason = "trial_ended" | "payment_failed" | "canceled";

export type BillingState =
  /** Billing isn't switched on (no Stripe key): everything works, nobody is asked to pay. */
  | { kind: "off" }
  | { kind: "exempt" }
  | { kind: "trial"; trialEndsAt: Date; daysLeft: number }
  | { kind: "subscribed"; inTrial: boolean; renewsAt: Date | null; cancelsAt: Date | null }
  /** Should have paid by now; still working until pausesAt. */
  | { kind: "grace"; reason: PauseReason; pausesAt: Date }
  /** New stamps and new cards are stopped. Existing cards and rewards keep working. */
  | { kind: "paused"; reason: PauseReason };

/** Where a café stands. Pure, so the rules can be tested without Stripe or a clock. */
export function billingState(shop: BillingShop, now: Date, enabled: boolean): BillingState {
  if (shop.billingExempt) return { kind: "exempt" };
  if (!enabled) return { kind: "off" };
  const status = shop.subscriptionStatus ?? "";

  if (PAYING.has(status)) {
    const end = shop.subscriptionPeriodEnd;
    return {
      kind: "subscribed",
      inTrial: status === "trialing",
      renewsAt: shop.subscriptionCancelAtPeriodEnd ? null : end,
      cancelsAt: shop.subscriptionCancelAtPeriodEnd ? end : null,
    };
  }

  if (FAILING.has(status)) {
    const pausesAt = new Date((shop.pastDueSince ?? now).getTime() + GRACE_DAYS * DAY);
    return now < pausesAt ? { kind: "grace", reason: "payment_failed", pausesAt } : { kind: "paused", reason: "payment_failed" };
  }

  // No subscription, or one that ended (canceled, never completed).
  if (now < shop.trialEndsAt) {
    return { kind: "trial", trialEndsAt: shop.trialEndsAt, daysLeft: Math.max(1, Math.ceil((shop.trialEndsAt.getTime() - now.getTime()) / DAY)) };
  }
  const reason: PauseReason = status === "canceled" ? "canceled" : "trial_ended";
  const pausesAt = new Date(shop.trialEndsAt.getTime() + GRACE_DAYS * DAY);
  return now < pausesAt ? { kind: "grace", reason, pausesAt } : { kind: "paused", reason };
}

export function isPaused(state: BillingState): boolean {
  return state.kind === "paused";
}

/** Whether the café can start a subscription (as opposed to managing one it has). */
export function needsPayment(state: BillingState): boolean {
  return state.kind === "trial" || state.kind === "grace" || state.kind === "paused";
}

/** What staff and customers see when a café is paused. Never mentions money. */
export const PAUSED_SIGNUP_MESSAGE = "This café isn't taking new cards right now. Ask at the counter.";
export const PAUSED_STAFF_MESSAGE ="Stamping is paused for this café. Ask the owner to check Billing in their dashboard. Rewards can still be redeemed.";

/**
 * Trial end to hand Stripe at checkout, as a unix time. Stripe wants it at least 48 hours away, so a café
 * paying in its last two days gets a day or so extra. Undefined once the trial is over: charge now.
 */
export function checkoutTrialEnd(trialEndsAt: Date, now: Date): number | undefined {
  if (trialEndsAt <= now) return undefined;
  const earliest = now.getTime() + 49 * 3_600_000;
  return Math.ceil(Math.max(trialEndsAt.getTime(), earliest) / 1000);
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString("en-CA", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Toronto" });
}
