import { describe, expect, it } from "vitest";
import { billingState, checkoutTrialEnd, type BillingShop } from "@/lib/billing/state";
import { reminderFor, STAGE } from "@/lib/billing/reminders";

const DAY = 86_400_000;
const now = new Date("2027-01-15T12:00:00Z");
const at = (days: number) => new Date(now.getTime() + days * DAY);

function shop(o: Partial<BillingShop> = {}): BillingShop {
  return { billingExempt: false, trialEndsAt: at(10), subscriptionStatus: null, subscriptionPeriodEnd: null, subscriptionCancelAtPeriodEnd: false, pastDueSince: null, ...o };
}

describe("billingState", () => {
  it("is off until Stripe is set up, and exempt cafés are never billed", () => {
    expect(billingState(shop({ trialEndsAt: at(-60) }), now, false).kind).toBe("off");
    expect(billingState(shop({ billingExempt: true, trialEndsAt: at(-60) }), now, true).kind).toBe("exempt");
  });

  it("counts down the free pilot", () => {
    expect(billingState(shop({ trialEndsAt: at(10) }), now, true)).toMatchObject({ kind: "trial", daysLeft: 10 });
    expect(billingState(shop({ trialEndsAt: at(0.2) }), now, true)).toMatchObject({ kind: "trial", daysLeft: 1 });
  });

  it("gives 7 days after the pilot, then pauses", () => {
    expect(billingState(shop({ trialEndsAt: at(-3) }), now, true)).toMatchObject({ kind: "grace", reason: "trial_ended", pausesAt: at(4) });
    expect(billingState(shop({ trialEndsAt: at(-8) }), now, true)).toEqual({ kind: "paused", reason: "trial_ended" });
  });

  it("treats a café with a card on file as subscribed, even during the pilot", () => {
    expect(billingState(shop({ subscriptionStatus: "trialing", subscriptionPeriodEnd: at(10) }), now, true)).toEqual({ kind: "subscribed", inTrial: true, renewsAt: at(10), cancelsAt: null });
    expect(billingState(shop({ trialEndsAt: at(-90), subscriptionStatus: "active", subscriptionPeriodEnd: at(5), subscriptionCancelAtPeriodEnd: true }), now, true)).toMatchObject({ kind: "subscribed", renewsAt: null, cancelsAt: at(5) });
  });

  it("gives 7 days after a failed payment", () => {
    expect(billingState(shop({ trialEndsAt: at(-90), subscriptionStatus: "past_due", pastDueSince: at(-2) }), now, true)).toMatchObject({ kind: "grace", reason: "payment_failed", pausesAt: at(5) });
    expect(billingState(shop({ trialEndsAt: at(-90), subscriptionStatus: "unpaid", pastDueSince: at(-10) }), now, true)).toEqual({ kind: "paused", reason: "payment_failed" });
  });

  it("pauses a cancelled plan once it has run out", () => {
    expect(billingState(shop({ trialEndsAt: at(-90), subscriptionStatus: "canceled" }), now, true)).toEqual({ kind: "paused", reason: "canceled" });
    // Cancelled during the pilot: the pilot still runs to its end.
    expect(billingState(shop({ trialEndsAt: at(4), subscriptionStatus: "canceled" }), now, true).kind).toBe("trial");
  });
});

describe("checkoutTrialEnd", () => {
  it("keeps the pilot's end, but never less than Stripe's 48 hours", () => {
    expect(checkoutTrialEnd(at(10), now)).toBe(Math.ceil(at(10).getTime() / 1000));
    expect(checkoutTrialEnd(at(1), now)! * 1000).toBeGreaterThanOrEqual(now.getTime() + 48 * 3_600_000);
  });

  it("charges straight away once the pilot is over", () => {
    expect(checkoutTrialEnd(at(-1), now)).toBeUndefined();
  });
});

describe("reminderFor", () => {
  const trial = (daysLeft: number) => ({ kind: "trial" as const, trialEndsAt: at(daysLeft), daysLeft });

  it("emails a week before, the day before, at the end and when paused, once each", () => {
    expect(reminderFor(trial(12), STAGE.none)).toBeNull();
    expect(reminderFor(trial(7), STAGE.none)).toEqual({ stage: STAGE.weekLeft, kind: "weekLeft" });
    expect(reminderFor(trial(6), STAGE.weekLeft)).toBeNull();
    expect(reminderFor(trial(1), STAGE.weekLeft)).toEqual({ stage: STAGE.lastDay, kind: "lastDay" });
    expect(reminderFor({ kind: "grace", reason: "trial_ended", pausesAt: at(7) }, STAGE.lastDay)).toEqual({ stage: STAGE.grace, kind: "grace" });
    expect(reminderFor({ kind: "paused", reason: "trial_ended" }, STAGE.grace)).toEqual({ stage: STAGE.paused, kind: "paused" });
    expect(reminderFor({ kind: "paused", reason: "trial_ended" }, STAGE.paused)).toBeNull();
  });

  it("skips straight to the right email if earlier ones were missed", () => {
    expect(reminderFor({ kind: "paused", reason: "trial_ended" }, STAGE.none)).toEqual({ stage: STAGE.paused, kind: "paused" });
  });

  it("never emails paying or exempt cafés", () => {
    expect(reminderFor({ kind: "subscribed", inTrial: false, renewsAt: at(3), cancelsAt: null }, STAGE.none)).toBeNull();
    expect(reminderFor({ kind: "exempt" }, STAGE.none)).toBeNull();
  });
});
