import type { Card } from "@/lib/db/schema";

/**
 * Who a card belongs to. A confirmed phone number or a confirmed email ties a card to a person: either
 * unlocks rewards and gets the card back on a new phone. Welcome stamps are split between the two asks,
 * phone first.
 */

type IdCard = Pick<Card, "email" | "emailConfirmedAt" | "phone">;

/** Rewards hand over only on a card someone has proved is theirs. */
export function canRedeem(card: IdCard): boolean {
  return !!card.phone || !!(card.email && card.emailConfirmedAt);
}

/** A card nobody has claimed yet (no number, no email): the kind folded into another on the same phone. */
export function isGuestCard(card: Pick<Card, "email" | "phone">): boolean {
  return !card.email && !card.phone;
}

/** Of a café's welcome stamps, how many the phone number unlocks (the rest wait on the email). 2 → 1 + 1, 3 → 2 + 1. */
export function phoneShare(welcomeStamps: number): number {
  return Math.ceil(Math.max(0, welcomeStamps) / 2);
}

export type WelcomeAsk = "number" | "email" | "both";

/** Free stamps still waiting on a detail the customer hasn't given yet, and which detail to ask for. */
export function welcomeWaiting(card: Pick<Card, "email" | "phone" | "pendingWelcomeStamps" | "pendingPhoneStamps">): { n: number; ask: WelcomeAsk } | null {
  // `?? 0`: cards built before the phone columns (old fixtures, cached rows) have no pendingPhoneStamps.
  const forNumber = card.phone ? 0 : card.pendingPhoneStamps ?? 0;
  const forEmail = card.email ? 0 : card.pendingWelcomeStamps ?? 0;
  const n = forNumber + forEmail;
  if (n <= 0) return null;
  return { n, ask: forNumber && forEmail ? "both" : forNumber ? "number" : "email" };
}

/** "Add your number", "Add your email", "Add your number and email". */
export function askLabel(ask: WelcomeAsk): string {
  return ask === "both" ? "Add your number and email" : ask === "number" ? "Add your number" : "Add your email";
}

/** What to ask for before a ready reward can be redeemed. A number is quickest, so ask for that. */
export function redeemAsk(card: IdCard): string {
  return card.email && !card.emailConfirmedAt ? "Add your number or confirm your email" : "Add your number";
}
