import { requireShop } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { billingEnabled, shopBillingState, syncCheckoutSession } from "@/lib/billing/stripe";
import { formatDate, GRACE_DAYS, PRICE_LABEL, TRIAL_DAYS, type BillingState } from "@/lib/billing/state";
import { Badge } from "@/components/ui/badge";
import { BillingSubmit } from "./submit";
import { Card, CardTitle } from "@/components/ui/card";
import { openBillingPortal, startCheckout } from "./actions";

export const metadata = { title: "Billing" };

const ERRORS: Record<string, string> = {
  stripe: "We couldn't open the payment page. Try again in a minute.",
  portal: "We couldn't open your billing page. Try again in a minute.",
};

export default async function BillingPage({ searchParams }: PageProps<"/dashboard/billing">) {
  let { shop } = await requireShop();
  const sp = await searchParams;
  let justPaid = false;
  // Back from Stripe checkout: record it now rather than waiting for the webhook.
  if (typeof sp.session === "string" && billingEnabled()) {
    try {
      const synced = await syncCheckoutSession(db, shop, sp.session);
      if (synced) {
        shop = synced;
        justPaid = true;
      }
    } catch (e) {
      console.error("[billing] checkout sync failed", e);
    }
  }
  const state = shopBillingState(shop);
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="max-w-xl text-ink-soft">{PRICE_LABEL} a month after a free {TRIAL_DAYS}-day pilot. Cancel any time.</p>
      </div>

      {error && <p className="rounded-xl border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger" role="alert">{error}</p>}
      {justPaid && <p className="rounded-xl border border-ok/30 bg-green-50 px-4 py-3 text-sm text-ok" role="status">Thanks, your payment details are saved.</p>}

      <StatusCard state={state} hasCustomer={!!shop.stripeCustomerId} />

      <Card>
        <CardTitle>How it works</CardTitle>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
          <li>Your card details go to Stripe, our payment provider. We never see or store them.</li>
          <li>Add them any time during the pilot. Nothing is charged until the pilot ends.</li>
          <li>Then it&rsquo;s {PRICE_LABEL} a month, billed monthly. Stripe emails you a receipt each time.</li>
          <li>Cancel from this page whenever you like. It stops at the end of the month you&rsquo;ve paid for.</li>
          <li>If the pilot ends or a payment fails, everything keeps working for {GRACE_DAYS} more days. After that, new stamps and sign-ups pause until it&rsquo;s sorted. Your customers&rsquo; cards and rewards stay safe.</li>
        </ul>
      </Card>
    </div>
  );
}

function StatusCard({ state, hasCustomer }: { state: BillingState; hasCustomer: boolean }) {
  const pay = (label: string) => (
    <form action={startCheckout}>
      <BillingSubmit>{label}</BillingSubmit>
    </form>
  );
  const manage = hasCustomer && (
    <form action={openBillingPortal}>
      <BillingSubmit variant="secondary" size="md">Manage billing</BillingSubmit>
    </form>
  );

  switch (state.kind) {
    case "off":
      return (
        <Card>
          <Badge>Free</Badge>
          <p className="mt-3 text-ink-soft">Billing isn&rsquo;t switched on yet, so there&rsquo;s nothing to pay. We&rsquo;ll let you know before that changes.</p>
        </Card>
      );
    case "exempt":
      return (
        <Card>
          <Badge tone="ok">No charge</Badge>
          <p className="mt-3 text-ink-soft">Your café is on us. There&rsquo;s nothing to pay.</p>
        </Card>
      );
    case "trial":
      return (
        <Card className="space-y-4">
          <div>
            <Badge tone="accent">Free pilot</Badge>
            <p className="mt-3 font-heading text-2xl text-ink">{state.daysLeft} {state.daysLeft === 1 ? "day" : "days"} left</p>
            <p className="mt-1 text-sm text-ink-soft">Your pilot ends on {formatDate(state.trialEndsAt)}. Add payment details before then to keep stamping. You won&rsquo;t be charged until it ends.</p>
          </div>
          {pay("Add payment details")}
        </Card>
      );
    case "subscribed":
      return (
        <Card className="space-y-4">
          <div>
            <Badge tone="ok">{state.cancelsAt ? "Cancelling" : "Active"}</Badge>
            <p className="mt-3 text-ink-soft">
              {state.cancelsAt
                ? `Your plan stops on ${formatDate(state.cancelsAt)}. Changed your mind? You can restart it from Manage billing.`
                : state.inTrial && state.renewsAt
                  ? `Payment details saved. Your first ${PRICE_LABEL} charge is on ${formatDate(state.renewsAt)}.`
                  : state.renewsAt
                    ? `${PRICE_LABEL} a month. Next payment on ${formatDate(state.renewsAt)}.`
                    : `${PRICE_LABEL} a month.`}
            </p>
          </div>
          {manage}
        </Card>
      );
    case "grace": {
      const failed = state.reason === "payment_failed";
      return (
        <Card className="space-y-4 border-honey/60">
          <div>
            <Badge tone="danger">{failed ? "Payment failed" : state.reason === "canceled" ? "Plan ended" : "Pilot ended"}</Badge>
            <p className="mt-3 text-ink-soft">
              {failed ? "Your last payment didn't go through. " : "Add payment details to keep stamping. "}
              Everything keeps working until {formatDate(state.pausesAt)}, then new stamps and sign-ups pause.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {failed && hasCustomer ? (
              <form action={openBillingPortal}><BillingSubmit>Update payment</BillingSubmit></form>
            ) : (
              pay("Add payment details")
            )}
          </div>
        </Card>
      );
    }
    case "paused":
      return (
        <Card className="space-y-4 border-danger/40">
          <div>
            <Badge tone="danger">Paused</Badge>
            <p className="mt-3 text-ink-soft">Staff can&rsquo;t add stamps and new customers can&rsquo;t sign up. Existing cards and rewards still work. Add payment details and it switches back on straight away.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {state.reason === "payment_failed" && hasCustomer ? (
              <form action={openBillingPortal}><BillingSubmit>Update payment</BillingSubmit></form>
            ) : (
              pay("Add payment details")
            )}
          </div>
        </Card>
      );
  }
}
