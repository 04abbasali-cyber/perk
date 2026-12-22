import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import type { Db, DbOrTx } from "@/lib/db/client";
import { cards, consents, offers, offerUses, shops, type Card, type Offer, type OfferKind } from "@/lib/db/schema";
import { DomainError } from "./errors";
import { canRedeem } from "./identity";
import { DOUBLE_TEXT, OFFERS_PER_WINDOW, OFFER_MAX_DAYS, OFFER_TEXT_MAX, OFFER_WINDOW_DAYS } from "./offer-text";

/**
 * Offers a café puts on its customers' stamp cards. Only customers who turned offers on get them, one offer
 * runs at a time, and a café can send two in any 30 days: the wording customers agree to says so, and the
 * cap is what keeps a stamp card from turning into an ad channel.
 */
const DAY = 86_400_000;

/** Ledger note on the second stamp of a double. */
export const DOUBLE_NOTE = "Double stamps offer";

/** An offer can't be sent, used or ended. The message is written for whoever is reading the screen. */
export class OfferRefused extends DomainError {
  constructor(message: string) { super("offer_refused", message); }
}

type OfferCard = Pick<Card, "id" | "shopId" | "offersOptIn" | "mergedIntoId">;

/** The offer running at a shop right now, whoever it was sent to. */
export async function runningOffer(db: DbOrTx, shopId: string, now: Date = new Date()): Promise<Offer | null> {
  const [o] = await db.select().from(offers).where(and(eq(offers.shopId, shopId), isNull(offers.endedAt), gt(offers.endsAt, now))).orderBy(desc(offers.createdAt)).limit(1);
  return o ?? null;
}

/** The offer this card can use now. Null when offers are off, none is running, or its free extra is already used. */
export async function liveOffer(db: DbOrTx, card: OfferCard, now: Date = new Date()): Promise<Offer | null> {
  if (!card.offersOptIn || card.mergedIntoId) return null;
  const o = await runningOffer(db, card.shopId, now);
  if (o?.kind !== "extra") return o;
  const used = await db.select({ id: offerUses.cardId }).from(offerUses).where(and(eq(offerUses.offerId, o.id), eq(offerUses.cardId, card.id)));
  return used.length ? null : o;
}

/** Notes that a card used an offer. False when it already had. */
export async function recordOfferUse(db: DbOrTx, offerId: string, cardId: string, now: Date): Promise<boolean> {
  const rows = await db.insert(offerUses).values({ offerId, cardId, createdAt: now }).onConflictDoNothing().returning();
  return rows.length > 0;
}

/** Staff handed over the free extra. Once per customer, and only on a card someone has proved is theirs, like a reward. */
export async function giveExtra(db: Db, shopId: string, cardId: string, now: Date = new Date()): Promise<{ card: Card; offer: Offer }> {
  return db.transaction(async (tx) => {
    const [card] = await tx.select().from(cards).where(and(eq(cards.id, cardId), eq(cards.shopId, shopId))).for("update");
    const offer = card ? await liveOffer(tx, card, now) : null;
    if (!card || offer?.kind !== "extra") throw new OfferRefused("This customer has no free extra to use. It may have ended, or they've had it.");
    if (!canRedeem(card)) throw new OfferRefused("They need to add their number on their card first.");
    if (!(await recordOfferUse(tx, offer.id, cardId, now))) throw new OfferRefused("They've already had this one.");
    // Bumped so the phone fetches a pass without the offer on it.
    const [updated] = await tx.update(cards).set({ updatedAt: now }).where(eq(cards.id, cardId)).returning();
    return { card: updated, offer };
  });
}

/** The customer switched offers on or off on their card. Logged with the exact wording they saw. */
export async function setOffersOptIn(db: Db, shopId: string, cardId: string, on: boolean, wording: string, now: Date = new Date()): Promise<Card | null> {
  return db.transaction(async (tx) => {
    const [card] = await tx.select().from(cards).where(and(eq(cards.id, cardId), eq(cards.shopId, shopId))).for("update");
    if (!card || card.offersOptIn === on) return card ?? null;
    const [updated] = await tx.update(cards).set({ offersOptIn: on, updatedAt: now }).where(eq(cards.id, cardId)).returning();
    await tx.insert(consents).values({ shopId, cardId, kind: "wallet_offers", granted: on, wording, createdAt: now });
    return updated;
  });
}

const audience = (shopId: string) => and(eq(cards.shopId, shopId), eq(cards.offersOptIn, true), isNull(cards.mergedIntoId))!;

export async function offerAudience(db: DbOrTx, shopId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(cards).where(audience(shopId));
  return Number(r?.n ?? 0);
}

export type OfferQuota = { left: number; /** When the next one frees up, if none are left. */ nextAt: Date | null };

export async function offerQuota(db: DbOrTx, shopId: string, now: Date = new Date()): Promise<OfferQuota> {
  const since = new Date(now.getTime() - OFFER_WINDOW_DAYS * DAY);
  const sent = await db.select({ at: offers.createdAt }).from(offers).where(and(eq(offers.shopId, shopId), gt(offers.createdAt, since))).orderBy(desc(offers.createdAt));
  const left = Math.max(0, OFFERS_PER_WINDOW - sent.length);
  return { left, nextAt: left ? null : new Date(sent[OFFERS_PER_WINDOW - 1].at.getTime() + OFFER_WINDOW_DAYS * DAY) };
}

export type OfferInput = { kind: OfferKind; text: string; endsOn: string; endsAt: Date };

/** Checks an offer before it goes out. Returns the clean version, or what to fix. */
export function parseOffer(raw: { kind: string; text: string; endsOn: string; endsAt: string }, now: Date = new Date()): { ok: true; data: OfferInput } | { ok: false; errors: { text?: string; ends?: string } } {
  const kind: OfferKind = raw.kind === "double" || raw.kind === "extra" ? raw.kind : "message";
  const text = kind === "double" ? DOUBLE_TEXT : raw.text.trim().replace(/\s+/g, " ");
  const errors: { text?: string; ends?: string } = {};
  if (text.length < 3) errors.text = kind === "extra" ? "Say what they get." : "Write your message.";
  else if (text.length > OFFER_TEXT_MAX) errors.text = `Keep it under ${OFFER_TEXT_MAX} characters.`;

  // endsAt is the end of endsOn on the owner's own clock, so it has to land within a day or so of it.
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw.endsOn) ? new Date(`${raw.endsOn}T00:00:00Z`).getTime() : NaN;
  const endsAt = new Date(raw.endsAt);
  const after = endsAt.getTime() - day;
  if (Number.isNaN(after) || after < 0 || after > 2 * DAY) errors.ends = "Pick the last day.";
  else if (endsAt <= now) errors.ends = "That day has already passed.";
  else if (endsAt.getTime() - now.getTime() > (OFFER_MAX_DAYS + 1) * DAY) errors.ends = "Keep it within a month.";
  if (errors.text || errors.ends) return { ok: false, errors };
  return { ok: true, data: { kind, text, endsOn: raw.endsOn, endsAt } };
}

/** Marks every card that gets offers as changed, so phones re-fetch the pass. */
async function touchAudience(db: DbOrTx, shopId: string, now: Date): Promise<number> {
  return (await db.update(cards).set({ updatedAt: now }).where(audience(shopId)).returning({ id: cards.id })).length;
}

/** Puts an offer on every opted-in card. The caller tells the wallets. */
export async function sendOffer(db: Db, shopId: string, input: OfferInput, now: Date = new Date()): Promise<Offer> {
  return db.transaction(async (tx) => {
    // The lock makes two taps on Send take turns, so the cap holds.
    await tx.select({ id: shops.id }).from(shops).where(eq(shops.id, shopId)).for("update");
    if (await runningOffer(tx, shopId, now)) throw new OfferRefused("You already have an offer running. End it before sending another.");
    if (!(await offerQuota(tx, shopId, now)).left) throw new OfferRefused(`You've sent ${OFFERS_PER_WINDOW} offers in the last ${OFFER_WINDOW_DAYS} days, which is the limit.`);
    const recipients = await touchAudience(tx, shopId, now);
    if (!recipients) throw new OfferRefused("No customers have turned on offers yet, so there's no one to send this to.");
    const [o] = await tx.insert(offers).values({ shopId, ...input, recipients, createdAt: now }).returning();
    return o;
  });
}

/** Owner stops the running offer early. It still counts towards the cap: people were already told. */
export async function endOffer(db: Db, shopId: string, offerId: string, now: Date = new Date()): Promise<Offer | null> {
  return db.transaction(async (tx) => {
    const [o] = await tx.update(offers).set({ endedAt: now }).where(and(eq(offers.id, offerId), eq(offers.shopId, shopId), isNull(offers.endedAt))).returning();
    if (o) await touchAudience(tx, shopId, now);
    return o ?? null;
  });
}

/** Daily job: offers whose last day has passed. Closes them and marks the cards changed; the caller updates the wallets. */
export async function closeExpiredOffers(db: Db, now: Date = new Date()): Promise<Offer[]> {
  const due = await db.update(offers).set({ endedAt: now }).where(and(isNull(offers.endedAt), lte(offers.endsAt, now))).returning();
  for (const shopId of new Set(due.map((o) => o.shopId))) await touchAudience(db, shopId, now);
  return due;
}

export type OfferRow = Offer & { used: number };

/** Sent offers, newest first, with how many customers used each. */
export async function listOffers(db: DbOrTx, shopId: string, limit = 12): Promise<OfferRow[]> {
  const rows = await db
    .select({ offer: offers, used: sql<number>`(select count(*) from offer_uses u where u.offer_id = "offers"."id")::int` })
    .from(offers)
    .where(eq(offers.shopId, shopId))
    .orderBy(desc(offers.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r.offer, used: Number(r.used) }));
}
