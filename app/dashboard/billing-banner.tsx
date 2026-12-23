import Link from "next/link";
import type { BillingState } from "@/lib/billing/state";
import { formatDate } from "@/lib/billing/state";

/** Strip across the top of the dashboard in the last week of the pilot, after it, and while paused. */
export function BillingBanner({ state }: { state: BillingState }) {
  let text: string | null = null;
  let urgent = false;
  if (state.kind === "trial" && state.daysLeft <= 7) {
    text = `Your free pilot ends in ${state.daysLeft} ${state.daysLeft === 1 ? "day" : "days"}. Add payment details to keep stamping.`;
  } else if (state.kind === "grace") {
    text = state.reason === "payment_failed"
      ? `Your last payment didn't go through. Stamping pauses on ${formatDate(state.pausesAt)} unless it's updated.`
      : `Your pilot has ended. Stamping pauses on ${formatDate(state.pausesAt)} unless you add payment details.`;
    urgent = true;
  } else if (state.kind === "paused") {
    text = "Stamping and sign-ups are paused. Customers' cards and rewards are safe.";
    urgent = true;
  }
  if (!text) return null;
  return (
    <div role="status" className={`no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${urgent ? "border-danger/30 bg-red-50 text-danger" : "border-honey/50 bg-[#fbf3e1] text-ink"}`}>
      <span>{text}</span>
      <Link href="/dashboard/billing" className="font-semibold underline underline-offset-2">{state.kind === "paused" ? "Turn it back on" : "Go to billing"}</Link>
    </div>
  );
}
