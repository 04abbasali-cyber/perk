import { and, eq, inArray, isNull, not, or } from "drizzle-orm";
import type { DbOrTx } from "@/lib/db/client";
import { owners, shopOwners, shops, type Shop } from "@/lib/db/schema";
import { buildBillingEmail, type EmailContent } from "@/lib/email/templates";
import { getEnv } from "@/lib/env";
import { billingState, formatDate, GRACE_DAYS, PRICE_LABEL, type BillingState } from "./state";

/** billing_email_stage values: each email goes once, in this order. Paying again resets it to 0. */
export const STAGE = { none: 0, weekLeft: 1, lastDay: 2, grace: 3, paused: 4 } as const;

/** The email a café should get now, if any, and the stage it moves to. */
export function reminderFor(state: BillingState, stage: number): { stage: number; kind: "weekLeft" | "lastDay" | "grace" | "paused" } | null {
  const want =
    state.kind === "trial" ? (state.daysLeft <= 1 ? STAGE.lastDay : state.daysLeft <= 7 ? STAGE.weekLeft : STAGE.none)
    : state.kind === "grace" ? STAGE.grace
    : state.kind === "paused" ? STAGE.paused
    : STAGE.none;
  if (want <= stage) return null;
  const kind = (["weekLeft", "lastDay", "grace", "paused"] as const)[want - 1];
  return { stage: want, kind };
}

export function reminderEmail(kind: "weekLeft" | "lastDay" | "grace" | "paused", shop: Pick<Shop, "name">, state: BillingState, url: string): EmailContent {
  const price = `${PRICE_LABEL} a month`;
  switch (kind) {
    case "weekLeft":
    case "lastDay": {
      const ends = state.kind === "trial" ? formatDate(state.trialEndsAt) : "soon";
      return buildBillingEmail({
        heading: kind === "lastDay" ? `Your ${shop.name} pilot ends tomorrow` : `A week left on your ${shop.name} pilot`,
        body: [
          `Your free pilot ends on ${ends}. To keep your stamp cards running, add a payment card in your dashboard. It's ${price}, and nothing is charged until the pilot ends.`,
          `Not for you? Do nothing. We'll pause new stamps a week after the pilot ends, and you can still export your customer list.`,
        ],
        url,
        cta: "Add payment details",
      });
    }
    case "grace": {
      const pauses = state.kind === "grace" ? formatDate(state.pausesAt) : `in ${GRACE_DAYS} days`;
      const failed = state.kind === "grace" && state.reason === "payment_failed";
      return buildBillingEmail({
        heading: failed ? `Your ${shop.name} payment didn't go through` : `Your ${shop.name} pilot has ended`,
        body: [
          failed
            ? `We couldn't take this month's payment. Update your card in the dashboard and everything carries on.`
            : `Thanks for trying it. To keep stamping, add a payment card in your dashboard. It's ${price}.`,
          `Your cards keep working until ${pauses}. After that, staff can't add stamps and new customers can't sign up until it's sorted. Existing cards and rewards stay safe.`,
        ],
        url,
        cta: failed ? "Update payment" : "Add payment details",
      });
    }
    case "paused":
      return buildBillingEmail({
        heading: `Stamping is paused at ${shop.name}`,
        body: [
          `Staff can't add stamps and new customers can't sign up right now. Your customers' cards and rewards are safe, and redeeming still works.`,
          `Add a payment card in your dashboard and it all switches back on straight away. It's ${price}.`,
        ],
        url,
        cta: "Turn it back on",
      });
  }
}

type Send = (to: string, content: EmailContent, url: string) => Promise<void>;

/**
 * Daily: email owners whose pilot is ending, whose payment is overdue, or whose cards just paused.
 * Each email goes once (billing_email_stage). Does nothing until billing is switched on.
 */
export async function sendBillingReminders(db: DbOrTx, send: Send, now = new Date(), enabled = !!getEnv().STRIPE_SECRET_KEY): Promise<{ sent: number }> {
  if (!enabled) return { sent: 0 };
  const candidates = await db
    .select()
    .from(shops)
    .where(and(eq(shops.billingExempt, false), or(isNull(shops.subscriptionStatus), not(inArray(shops.subscriptionStatus, ["active", "trialing"])))));
  const url = `${getEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/dashboard/billing`;
  let sent = 0;
  for (const shop of candidates) {
    const state = billingState(shop, now, true);
    const next = reminderFor(state, shop.billingEmailStage);
    if (!next) continue;
    const to = await ownerEmails(db, shop.id);
    const content = reminderEmail(next.kind, shop, state, url);
    try {
      for (const email of to) await send(email, content, url);
      sent += to.length;
    } catch (e) {
      console.error(`[billing] reminder for ${shop.slug} failed`, e);
      continue; // try again tomorrow
    }
    await db.update(shops).set({ billingEmailStage: next.stage }).where(eq(shops.id, shop.id));
  }
  return { sent };
}

async function ownerEmails(db: DbOrTx, shopId: string): Promise<string[]> {
  const rows = await db
    .select({ email: owners.email })
    .from(shopOwners)
    .innerJoin(owners, eq(owners.id, shopOwners.ownerId))
    .where(eq(shopOwners.shopId, shopId));
  return rows.map((r) => r.email);
}
