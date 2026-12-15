import type { Db } from "@/lib/db/client";
import type { Card, Shop } from "@/lib/db/schema";
import { getCard, resolveCard } from "@/lib/db/queries/cards";
import { confirmCardEmail, finishCard, joinCard } from "./cards";
import type { GoogleIntent, GoogleProfile } from "@/lib/auth/google-customer";

export type GoogleNotice = "taken" | "mismatch" | "lost";
export type GoogleOutcome = {
  /** Card to land on. */
  cardId: string;
  /** Hand this browser the card (signed cookie). */
  hold: boolean;
  /** Welcome stamps released now. */
  granted: number;
  /** Card whose pass should refresh. */
  changed?: Card;
  notice?: GoogleNotice;
};

const DEFAULT_NAME = "Friend";

/**
 * What a verified Google email does for a customer. Google has proved they own the address, so a card
 * with that email is theirs to open, and held welcome stamps are released straight away.
 */
export async function applyGoogleIntent(
  db: Db,
  shop: Shop,
  intent: GoogleIntent,
  profile: GoogleProfile,
  heldCardId: string | null,
  wording: { terms: string; marketing: string },
  now: Date = new Date(),
): Promise<GoogleOutcome> {
  const held = heldCardId ? await resolveCard(db, shop.id, heldCardId) : null;

  const confirm = async (cardId: string, hold: boolean, notice?: GoogleNotice): Promise<GoogleOutcome> => {
    const r = await confirmCardEmail(db, shop.id, cardId, now);
    return { cardId, hold, granted: r.granted, changed: r.granted > 0 || r.rewardEarned || r.card.pendingRewards.length > 0 ? r.card : undefined, notice };
  };

  const finish = async (card: Card): Promise<GoogleOutcome> => {
    const r = await finishCard(db, shop.id, card.id, {
      firstName: card.firstName || profile.firstName || DEFAULT_NAME,
      email: profile.email,
      marketingOptIn: false,
      marketingWording: wording.marketing,
    }, now);
    // The address already has a card here, and it's provably theirs: open that one instead.
    if (r.status === "email_taken") return confirm(r.other.id, true, "taken");
    return confirm(card.id, true);
  };

  if (intent.do === "join") {
    if (held) return held.email ? { cardId: held.id, hold: true, granted: 0 } : finish(held);
    const r = await joinCard(db, shop.id, { firstName: profile.firstName ?? DEFAULT_NAME, email: profile.email, marketingOptIn: false, wording }, now);
    return confirm(r.card.id, true);
  }

  if (intent.do === "finish") {
    // The page may predate a merge: the cookie's card and the page's card both resolve to the card kept.
    const target = intent.card ? await resolveCard(db, shop.id, intent.card) : null;
    if (!held || !target || held.id !== target.id) return { cardId: intent.card ?? "", hold: false, granted: 0, notice: "lost" };
    if (held.email) return held.email === profile.email ? confirm(held.id, true) : { cardId: held.id, hold: true, granted: 0 };
    return finish(held);
  }

  // open: the card must carry this exact email.
  const card = intent.card ? await getCard(db, shop.id, intent.card) : null;
  if (!card) return { cardId: intent.card ?? "", hold: false, granted: 0, notice: "lost" };
  if (card.email !== profile.email) return { cardId: card.id, hold: false, granted: 0, notice: "mismatch" };
  return confirm(card.id, true);
}
