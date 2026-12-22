import { and, desc, eq, ilike, isNull, lt, sql } from "drizzle-orm";
import type { Db, DbOrTx, Tx } from "@/lib/db/client";
import { cards, consents, events, offerUses, shops, walletRegistrations, type Card, type Event, type EventSource, type NewCard, type NewEvent, type Shop } from "@/lib/db/schema";
import { CardNotFound, EmailRequired, NoRewardAvailable, NothingToUndo, RecentlyStamped, ShopNotFound } from "./errors";
import { applyStamp } from "./tiers";
import { DOUBLE_NOTE, liveOffer, recordOfferUse } from "./offers";
import { canRedeem, isGuestCard, phoneShare } from "./identity";
import { generateShortCode, looksLikeShortCode, normalizeShortCode } from "@/lib/security/short-code";
import { randomToken } from "@/lib/security/random";

/** Who is changing a card. Never the customer: only staff, the owner or the system. */
export type Actor = { source: Exclude<EventSource, "customer_scan">; actor?: string | null };
export type MutationResult = {
  card: Card;
  events: Event[];
  duplicate?: boolean;
  /** True when this mutation banked at least one reward. */
  rewardEarned?: boolean;
  /** Labels banked by this mutation, in order. */
  rewardsEarned?: string[];
  /** Label handed over by a redeem. */
  redeemed?: string;
  /** A double-stamps offer added a second stamp. */
  doubled?: boolean;
};

/** Two barista scans of the same card within this window are treated as one. */
export const DUPLICATE_SCAN_WINDOW_MS = 5_000;
/** A second staff stamp within this window needs a confirm tap (two drinks is fine; a double scan isn't). */
export const RECENT_STAMP_CONFIRM_MS = 10 * 60_000;
/** Staff can take back a stamp for this long after adding it. */
export const UNDO_WINDOW_MS = 2 * 60_000;
/** Note on the ledger entry an undo writes; insights subtract these from visits. */
export const UNDO_NOTE = "Undo stamp";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function lockCard(tx: Tx, shopId: string, cardId: string): Promise<{ card: Card; shop: Shop }> {
  const rows = await tx.select().from(cards).where(and(eq(cards.id, cardId), eq(cards.shopId, shopId))).for("update");
  const card = rows[0];
  if (!card) throw new CardNotFound();
  const [shop] = await tx.select().from(shops).where(eq(shops.id, shopId));
  if (!shop) throw new ShopNotFound();
  return { card, shop };
}

async function appendEvents(tx: Tx, rows: NewEvent[]): Promise<Event[]> {
  if (rows.length === 0) return [];
  return tx.insert(events).values(rows).returning();
}

function rewardEvent(shopId: string, cardId: string, who: Actor, reward: string, now: Date): NewEvent {
  return { shopId, cardId, type: "reward_earned", delta: 0, source: who.source, actor: who.actor ?? null, note: reward, createdAt: now };
}

async function insertCardWithCode(tx: Tx, values: Omit<NewCard, "shortCode" | "appleAuthToken">): Promise<Card> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const shortCode = generateShortCode();
    const existing = await tx.select({ id: cards.id }).from(cards).where(and(eq(cards.shopId, values.shopId), eq(cards.shortCode, shortCode)));
    if (existing.length) continue;
    const [card] = await tx.insert(cards).values({ ...values, shortCode, appleAuthToken: randomToken(24) }).returning();
    return card;
  }
  throw new Error("Could not allocate a unique card code");
}

export async function createCard(db: Db, shopId: string, opts: { email?: string } = {}): Promise<MutationResult> {
  return db.transaction(async (tx) => {
    const [shop] = await tx.select({ id: shops.id }).from(shops).where(eq(shops.id, shopId));
    if (!shop) throw new ShopNotFound();
    const card = await insertCardWithCode(tx, { shopId, email: opts.email ?? null });
    const evs = await appendEvents(tx, [{ shopId, cardId: card.id, type: "card_created", delta: 0, source: "system" }]);
    return { card, events: evs };
  });
}

export type JoinInput = {
  firstName: string;
  email: string;
  birthMonth?: number | null;
  birthDay?: number | null;
  marketingOptIn: boolean;
  /** Exact checkbox wording shown, stored with the consent record. */
  wording: { terms: string; marketing: string };
};

export type JoinResult =
  | ({ status: "created" } & MutationResult)
  /** A card already exists for this email. Nothing was changed: the caller should email its link, never hand it over. */
  | { status: "existing"; card: Card };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

async function findByEmail(db: DbOrTx, shopId: string, email: string): Promise<Card | null> {
  const rows = await db.select().from(cards).where(and(eq(cards.shopId, shopId), eq(cards.email, email)));
  return rows[0] ?? null;
}

/**
 * Scan-to-Wallet: a card with no name or email. The shop's welcome stamps wait on the card until the
 * owner proves who they are, so a private tab can't farm free stamps. With `phones` on they're split:
 * some for a texted-and-confirmed number (confirmCardPhone), the rest for a confirmed email
 * (confirmCardEmail). Without it, all of them wait on the email.
 */
export async function createInstantCard(db: Db, shopId: string, termsWording: string, now: Date = new Date(), opts: { phones?: boolean } = {}): Promise<Card> {
  return db.transaction(async (tx) => {
    const [shop] = await tx.select().from(shops).where(eq(shops.id, shopId));
    if (!shop) throw new ShopNotFound();
    const welcome = Math.max(0, shop.welcomeStamps);
    const forPhone = opts.phones ? phoneShare(welcome) : 0;
    const card = await insertCardWithCode(tx, { shopId, pendingPhoneStamps: forPhone, pendingWelcomeStamps: welcome - forPhone, createdAt: now, updatedAt: now });
    await appendEvents(tx, [{ shopId, cardId: card.id, type: "card_created", delta: 0, source: "system", createdAt: now }]);
    await tx.insert(consents).values({ shopId, cardId: card.id, kind: "terms", granted: true, wording: termsWording, createdAt: now });
    return card;
  });
}

export type FinishInput = { firstName: string; email: string; birthMonth?: number | null; birthDay?: number | null; marketingOptIn: boolean; marketingWording: string };
export type FinishResult = { status: "saved"; card: Card } | { status: "email_taken"; other: Card };

/** Details added after a scan-to-Wallet card. The email stays unconfirmed until its link is tapped. */
export async function finishCard(db: Db, shopId: string, cardId: string, input: FinishInput, now: Date = new Date()): Promise<FinishResult> {
  const email = normalizeEmail(input.email);
  const other = await findByEmail(db, shopId, email);
  if (other && other.id !== cardId) return { status: "email_taken", other };
  try {
    return await db.transaction(async (tx) => {
      const { card } = await lockCard(tx, shopId, cardId);
      const changedEmail = card.email !== email;
      const [updated] = await tx
        .update(cards)
        .set({
          firstName: input.firstName.trim(),
          email,
          birthMonth: input.birthMonth ?? card.birthMonth,
          birthDay: input.birthDay ?? card.birthDay,
          ...(changedEmail ? { emailConfirmedAt: null } : {}),
          updatedAt: now,
        })
        .where(eq(cards.id, card.id))
        .returning();
      await tx.insert(consents).values({ shopId, cardId: card.id, kind: "marketing", granted: input.marketingOptIn, wording: input.marketingWording, createdAt: now });
      return { status: "saved" as const, card: updated };
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      const winner = await findByEmail(db, shopId, email);
      if (winner && winner.id !== cardId) return { status: "email_taken", other: winner };
    }
    throw e;
  }
}

/** The owner tapped the emailed link: mark the email confirmed and hand over any held welcome stamps. */
export async function confirmCardEmail(db: Db, shopId: string, cardId: string, now: Date = new Date()): Promise<MutationResult & { granted: number }> {
  return db.transaction(async (tx) => {
    const { card, shop } = await lockCard(tx, shopId, cardId);
    if (!card.email) return { card, events: [], granted: 0 };
    const granted = card.pendingWelcomeStamps;
    let state = { stamps: card.stamps, pendingRewards: card.pendingRewards };
    const earned: string[] = [];
    for (let i = 0; i < granted; i++) {
      const step = applyStamp(state, shop);
      if (step.earned) earned.push(step.earned);
      state = { stamps: step.stamps, pendingRewards: step.pendingRewards };
    }
    const [updated] = await tx
      .update(cards)
      .set({ emailConfirmedAt: card.emailConfirmedAt ?? now, pendingWelcomeStamps: 0, stamps: state.stamps, pendingRewards: state.pendingRewards, updatedAt: now })
      .where(eq(cards.id, card.id))
      .returning();
    const pending: NewEvent[] = [];
    if (granted > 0) pending.push({ shopId, cardId: card.id, type: "adjust", delta: granted, source: "system", note: "Welcome bonus", createdAt: now });
    for (const label of earned) pending.push(rewardEvent(shopId, card.id, { source: "system" }, label, now));
    const evs = await appendEvents(tx, pending);
    return { card: updated, events: evs, granted, rewardEarned: earned.length > 0, rewardsEarned: earned };
  });
}

export type PhoneResult =
  | ({ status: "saved"; granted: number } & MutationResult)
  /** Another card here already has this number. Nothing changed. */
  | { status: "phone_taken"; other: Card };

/**
 * The owner typed back the code texted to `phone` (E.164): save the number as confirmed and hand over the
 * welcome stamps held for it. Re-confirming the same number changes nothing; a new number replaces the old.
 */
export async function confirmCardPhone(db: Db, shopId: string, cardId: string, phone: string, now: Date = new Date()): Promise<PhoneResult> {
  const [taken] = await db.select().from(cards).where(and(eq(cards.shopId, shopId), eq(cards.phone, phone)));
  if (taken && taken.id !== cardId) return { status: "phone_taken", other: taken };
  try {
    return await db.transaction(async (tx) => {
      const { card, shop } = await lockCard(tx, shopId, cardId);
      const granted = card.pendingPhoneStamps;
      let state = { stamps: card.stamps, pendingRewards: card.pendingRewards };
      const earned: string[] = [];
      for (let i = 0; i < granted; i++) {
        const step = applyStamp(state, shop);
        if (step.earned) earned.push(step.earned);
        state = { stamps: step.stamps, pendingRewards: step.pendingRewards };
      }
      const [updated] = await tx
        .update(cards)
        .set({
          phone,
          phoneConfirmedAt: card.phone === phone ? card.phoneConfirmedAt ?? now : now,
          pendingPhoneStamps: 0,
          stamps: state.stamps,
          pendingRewards: state.pendingRewards,
          updatedAt: now,
        })
        .where(eq(cards.id, card.id))
        .returning();
      const pending: NewEvent[] = [];
      if (granted > 0) pending.push({ shopId, cardId: card.id, type: "adjust", delta: granted, source: "system", note: "Welcome bonus (phone)", createdAt: now });
      for (const label of earned) pending.push(rewardEvent(shopId, card.id, { source: "system" }, label, now));
      const evs = await appendEvents(tx, pending);
      return { status: "saved" as const, card: updated, events: evs, granted, rewardEarned: earned.length > 0, rewardsEarned: earned };
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      const [winner] = await db.select().from(cards).where(and(eq(cards.shopId, shopId), eq(cards.phone, phone)));
      if (winner && winner.id !== cardId) return { status: "phone_taken", other: winner };
    }
    throw e;
  }
}

/**
 * Moves a guest card's stamps, banked rewards and waiting welcome stamps onto `keeper` (both locked by the
 * caller's transaction) and voids the guest. Null when the guest was already merged or has been claimed.
 */
async function foldGuest(tx: Tx, shop: Shop, keeper: Card, dupId: string, now: Date): Promise<{ keeper: Card; gone: Card } | null> {
  const shopId = shop.id;
  const { card: dup } = await lockCard(tx, shopId, dupId);
  if (dup.mergedIntoId || !isGuestCard(dup)) return null;
  let state = { stamps: keeper.stamps, pendingRewards: [...keeper.pendingRewards, ...dup.pendingRewards] };
  const earned: string[] = [];
  for (let i = 0; i < dup.stamps; i++) {
    const step = applyStamp(state, shop);
    if (step.earned) earned.push(step.earned);
    state = { stamps: step.stamps, pendingRewards: step.pendingRewards };
  }
  const [kept] = await tx
    .update(cards)
    .set({
      stamps: state.stamps,
      pendingRewards: state.pendingRewards,
      pendingWelcomeStamps: keeper.emailConfirmedAt ? 0 : Math.max(keeper.pendingWelcomeStamps, dup.pendingWelcomeStamps),
      pendingPhoneStamps: keeper.phone ? 0 : Math.max(keeper.pendingPhoneStamps, dup.pendingPhoneStamps),
      offersOptIn: keeper.offersOptIn || dup.offersOptIn,
      lastStampedAt: [keeper.lastStampedAt, dup.lastStampedAt].filter(Boolean).sort((a, b) => b!.getTime() - a!.getTime())[0] ?? null,
      updatedAt: now,
    })
    .where(eq(cards.id, keeper.id))
    .returning();
  const [gone] = await tx
    .update(cards)
    .set({ mergedIntoId: keeper.id, stamps: 0, pendingRewards: [], pendingWelcomeStamps: 0, pendingPhoneStamps: 0, updatedAt: now })
    .where(eq(cards.id, dup.id))
    .returning();
  // The merged card is deleted later, consent log and all, so the yes to offers is written on the card that keeps it.
  if (dup.offersOptIn && !keeper.offersOptIn) {
    const [said] = await tx.select().from(consents).where(and(eq(consents.cardId, dup.id), eq(consents.kind, "wallet_offers"), eq(consents.granted, true))).orderBy(desc(consents.id)).limit(1);
    if (said) await tx.insert(consents).values({ shopId, cardId: keeper.id, kind: "wallet_offers", granted: true, wording: said.wording, createdAt: said.createdAt });
  }
  const evs: NewEvent[] = [];
  if (dup.stamps > 0) {
    evs.push({ shopId, cardId: keeper.id, type: "adjust", delta: dup.stamps, source: "system", note: "Merged duplicate card", createdAt: now });
    evs.push({ shopId, cardId: dup.id, type: "adjust", delta: -dup.stamps, source: "system", note: "Merged into another card", createdAt: now });
  }
  for (const label of earned) evs.push(rewardEvent(shopId, keeper.id, { source: "system" }, label, now));
  await appendEvents(tx, evs);
  return { keeper: kept, gone };
}

/**
 * The customer proved a number that already belongs to another card here (`keeperId`): fold this guest
 * card into it, so a fresh scan on a new phone doesn't leave them with two cards. Null if `guestId` isn't
 * a guest card any more.
 */
export async function foldGuestInto(db: Db, shopId: string, guestId: string, keeperId: string, now: Date = new Date()): Promise<{ shop: Shop; keeper: Card; gone: Card } | null> {
  if (guestId === keeperId) return null;
  return db.transaction(async (tx) => {
    const { card: keeper, shop } = await lockCard(tx, shopId, keeperId);
    const r = await foldGuest(tx, shop, keeper, guestId, now);
    return r ? { shop, ...r } : null;
  });
}

/**
 * One phone, one card per shop. When a phone's Wallet holds several cards for a shop (rescanning the
 * poster in a private tab, another browser), its guest cards (no number, no email) are folded into the
 * phone's main card: stamps and banked rewards move over, and the guest card's pass turns void. Claimed
 * cards are never merged into each other (two people can share a phone).
 */
export async function mergeDeviceCards(db: Db, deviceId: string, now: Date = new Date()): Promise<{ shop: Shop; keeper: Card; merged: Card[] }[]> {
  const rows = await db
    .select({ card: cards })
    .from(walletRegistrations)
    .innerJoin(cards, eq(cards.id, walletRegistrations.cardId))
    .where(and(eq(walletRegistrations.deviceLibraryId, deviceId), isNull(cards.mergedIntoId)));
  const byShop = new Map<string, Card[]>();
  for (const { card } of rows) byShop.set(card.shopId, [...(byShop.get(card.shopId) ?? []), card]);
  const out: { shop: Shop; keeper: Card; merged: Card[] }[] = [];
  for (const [shopId, list] of byShop) {
    if (list.length < 2) continue;
    const ranked = [...list].sort((a, b) =>
      Number(!isGuestCard(b)) - Number(!isGuestCard(a)) ||
      b.pendingRewards.length - a.pendingRewards.length ||
      b.stamps - a.stamps ||
      a.createdAt.getTime() - b.createdAt.getTime());
    const keeperId = ranked[0].id;
    const guests = ranked.slice(1).filter(isGuestCard).map((c) => c.id);
    if (guests.length === 0) continue;
    const result = await db.transaction(async (tx) => {
      const { card: keeper0, shop } = await lockCard(tx, shopId, keeperId);
      let keeper = keeper0;
      const merged: Card[] = [];
      for (const id of guests) {
        const r = await foldGuest(tx, shop, keeper, id, now);
        if (!r) continue;
        keeper = r.keeper;
        merged.push(r.gone);
      }
      return { shop, keeper, merged };
    });
    if (result.merged.length) out.push(result);
  }
  return out;
}

/**
 * The pass just landed in Wallet: flag the one-time "free stamps waiting" nudge and bump updatedAt so the
 * device re-fetches a pass whose Latest line changed (that change is what iOS shows on the lock screen).
 * Returns the card when the nudge applies, otherwise null.
 */
export async function markWelcomeNudge(db: DbOrTx, cardId: string, now: Date = new Date()): Promise<Card | null> {
  const [card] = await db
    .update(cards)
    .set({ welcomeNudgedAt: now, updatedAt: now })
    .where(and(
      eq(cards.id, cardId), isNull(cards.welcomeNudgedAt), isNull(cards.mergedIntoId),
      // Free stamps still waiting on a detail they haven't given (see welcomeWaiting).
      sql`(case when ${cards.phone} is null then ${cards.pendingPhoneStamps} else 0 end) + (case when ${cards.email} is null then ${cards.pendingWelcomeStamps} else 0 end) > 0`,
    ))
    .returning();
  return card ?? null;
}

/** Scan-to-Wallet cards nobody kept: no number or email, never stamped, not in a wallet, older than a week. `null` = every shop. */
export async function pruneAbandonedCards(db: DbOrTx, shopId: string | null, now: Date = new Date()): Promise<void> {
  // A string, not a Date: postgres-js can't serialise a Date in a raw sql`` template (pglite can, so tests passed).
  const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60_000).toISOString();
  const inShop = shopId ? sql`c.shop_id = ${shopId} and` : sql``;
  await db.execute(sql`
    delete from cards c
    where ${inShop} c.email is null and c.phone is null and c.last_stamped_at is null and c.stamps = 0
      and c.google_object_id is null and c.created_at < ${cutoff}::timestamptz
      and not exists (select 1 from wallet_registrations w where w.card_id = c.id)`);
  // Merged duplicates are only kept so their phone can fetch the voided pass; once it's deleted from Wallet, drop them.
  await db.execute(sql`
    delete from cards c
    where ${inShop} c.merged_into_id is not null
      and not exists (select 1 from wallet_registrations w where w.card_id = c.id)`);
}

/**
 * Sign-up form. New email: create the card with the shop's welcome stamps held for confirmation, and log
 * both consents (terms is always granted here; the form refuses to submit without it). Known email:
 * change nothing and return the existing card so its owner can be emailed the link.
 */
export async function joinCard(db: Db, shopId: string, input: JoinInput, now: Date = new Date()): Promise<JoinResult> {
  const email = normalizeEmail(input.email);
  const before = await findByEmail(db, shopId, email);
  if (before) return { status: "existing", card: before };
  try {
    return await db.transaction(async (tx) => {
      const [shop] = await tx.select().from(shops).where(eq(shops.id, shopId));
      if (!shop) throw new ShopNotFound();
      // Welcome stamps wait until the email is confirmed (confirmCardEmail), so a made-up address
      // in a private tab can't farm free stamps.
      const card = await insertCardWithCode(tx, {
        shopId,
        email,
        firstName: input.firstName.trim(),
        birthMonth: input.birthMonth ?? null,
        birthDay: input.birthDay ?? null,
        pendingWelcomeStamps: Math.max(0, shop.welcomeStamps),
        createdAt: now,
        updatedAt: now,
      });
      const evs = await appendEvents(tx, [{ shopId, cardId: card.id, type: "card_created", delta: 0, source: "system", createdAt: now }]);
      await tx.insert(consents).values([
        { shopId, cardId: card.id, kind: "terms", granted: true, wording: input.wording.terms, createdAt: now },
        { shopId, cardId: card.id, kind: "marketing", granted: input.marketingOptIn, wording: input.wording.marketing, createdAt: now },
      ]);
      return { status: "created" as const, card, events: evs };
    });
  } catch (e) {
    // Two sign-ups with the same email at once: the loser sees the winner's card.
    if (isUniqueViolation(e)) {
      const winner = await findByEmail(db, shopId, email);
      if (winner) return { status: "existing", card: winner };
    }
    throw e;
  }
}

/** Find a card by uuid or by short code, always scoped to the shop. */
export async function lookupCard(db: DbOrTx, shopId: string, idOrCode: string): Promise<Card | null> {
  const raw = idOrCode.trim();
  if (UUID_RE.test(raw)) {
    const rows = await db.select().from(cards).where(and(eq(cards.id, raw.toLowerCase()), eq(cards.shopId, shopId)));
    return rows[0] ?? null;
  }
  if (!looksLikeShortCode(raw)) return null;
  const rows = await db.select().from(cards).where(and(eq(cards.shopId, shopId), eq(cards.shortCode, normalizeShortCode(raw))));
  return rows[0] ?? null;
}

export async function stampCard(db: Db, shopId: string, cardId: string, who: Actor, now: Date = new Date(), opts: { confirmRecent?: boolean } = {}): Promise<MutationResult> {
  return db.transaction(async (tx) => {
    const { card, shop } = await lockCard(tx, shopId, cardId);
    const last = card.lastStampedAt?.getTime();

    if (who.source === "barista_scan" && last !== undefined && now.getTime() - last < DUPLICATE_SCAN_WINDOW_MS) {
      return { card, events: [], duplicate: true };
    }
    if (who.source === "barista_scan" && opts.confirmRecent === false && last !== undefined && now.getTime() - last < RECENT_STAMP_CONFIRM_MS) {
      throw new RecentlyStamped(card.lastStampedAt!);
    }
    let step = applyStamp({ stamps: card.stamps, pendingRewards: card.pendingRewards }, shop);
    const earned: string[] = [];
    const pending: NewEvent[] = [{ shopId, cardId, type: "stamp", delta: 1, source: who.source, actor: who.actor ?? null, createdAt: now }];
    if (step.earned) { earned.push(step.earned); pending.push(rewardEvent(shopId, cardId, who, step.earned, now)); }
    // Double stamps: the second one is an "adjust", so the visit still counts once.
    const offer = who.source === "barista_scan" ? await liveOffer(tx, card, now) : null;
    const doubled = offer?.kind === "double";
    if (doubled) {
      step = applyStamp(step, shop);
      pending.push({ shopId, cardId, type: "adjust", delta: 1, source: who.source, actor: who.actor ?? null, note: DOUBLE_NOTE, createdAt: now });
      if (step.earned) { earned.push(step.earned); pending.push(rewardEvent(shopId, cardId, who, step.earned, now)); }
      await recordOfferUse(tx, offer.id, cardId, now);
    }
    const [updated] = await tx
      .update(cards)
      .set({ stamps: step.stamps, pendingRewards: step.pendingRewards, lastStampedAt: now, updatedAt: now })
      .where(eq(cards.id, cardId))
      .returning();
    const evs = await appendEvents(tx, pending);
    return { card: updated, events: evs, rewardEarned: earned.length > 0, rewardsEarned: earned, doubled };
  });
}

/**
 * Take back the card's most recent staff stamp, if it's the last thing that happened to the card and
 * is under UNDO_WINDOW_MS old. A reward that stamp banked is un-banked too, and so is the second stamp
 * of a double-stamps offer. Writes an "adjust" entry (the ledger is append-only) and rewinds
 * last_stamped_at to the stamp before.
 */
export async function undoLastStamp(db: Db, shopId: string, cardId: string, who: Actor, now: Date = new Date()): Promise<MutationResult> {
  return db.transaction(async (tx) => {
    const { card, shop } = await lockCard(tx, shopId, cardId);
    const recent = await tx.select().from(events).where(eq(events.cardId, cardId)).orderBy(desc(events.id)).limit(4);
    // One tap writes up to four entries with the same time: the stamp, a doubled one, and any rewards they banked.
    const end = recent.findIndex((e) => e.type === "stamp");
    const tap = end < 0 ? [] : recent.slice(0, end + 1);
    const rewards = tap.filter((e) => e.type === "reward_earned");
    const bonus = tap.find((e) => e.type === "adjust" && e.note === DOUBLE_NOTE);
    const stamp = tap.length === 1 + rewards.length + (bonus ? 1 : 0) && tap.every((e) => e.createdAt.getTime() === tap[0].createdAt.getTime()) ? tap[end] : null;
    if (!stamp || stamp.source !== "barista_scan" || now.getTime() - stamp.createdAt.getTime() > UNDO_WINDOW_MS) throw new NothingToUndo();

    let pendingRewards = card.pendingRewards;
    for (const { note } of rewards) {
      const i = note ? pendingRewards.lastIndexOf(note) : -1;
      if (i < 0) throw new NothingToUndo();
      pendingRewards = [...pendingRewards.slice(0, i), ...pendingRewards.slice(i + 1)];
    }
    let stamps = card.stamps;
    for (let i = 0; i < (bonus ? 2 : 1); i++) {
      // A final reward reset the card to 0; put it back one short of full.
      stamps = stamps === 0 && rewards.length ? shop.stampsRequired - 1 : Math.max(0, stamps - 1);
    }
    const [prev] = await tx
      .select({ at: events.createdAt })
      .from(events)
      .where(and(eq(events.cardId, cardId), eq(events.type, "stamp"), lt(events.id, stamp.id)))
      .orderBy(desc(events.id))
      .limit(1);
    const [updated] = await tx
      .update(cards)
      .set({ stamps, pendingRewards, lastStampedAt: prev?.at ?? null, updatedAt: now })
      .where(eq(cards.id, cardId))
      .returning();
    if (bonus) {
      await appendEvents(tx, [{ shopId, cardId, type: "adjust", delta: -1, source: who.source, actor: who.actor ?? null, note: `${DOUBLE_NOTE} (taken back)`, createdAt: now }]);
      await tx.delete(offerUses).where(and(eq(offerUses.cardId, cardId), eq(offerUses.createdAt, stamp.createdAt)));
    }
    const evs = await appendEvents(tx, [{ shopId, cardId, type: "adjust", delta: -1, source: who.source, actor: who.actor ?? null, note: rewards.length ? `${UNDO_NOTE} (reward taken back)` : UNDO_NOTE, createdAt: now }]);
    return { card: updated, events: evs };
  });
}

/**
 * Staff search by first name, or by phone number (4+ digits match anywhere in it, so the last four
 * work): a few matches, most recent visitor first.
 */
export async function searchCardsByName(db: DbOrTx, shopId: string, q: string, limit = 6): Promise<Card[]> {
  const name = q.trim().replace(/[%_\\]/g, "");
  if (name.length < 2) return [];
  const digits = name.replace(/\D/g, "");
  const byPhone = /^[\d\s().+-]+$/.test(name) && digits.length >= 4;
  return db
    .select()
    .from(cards)
    .where(and(eq(cards.shopId, shopId), isNull(cards.mergedIntoId), byPhone ? sql`${cards.phone} like ${`%${digits}%`}` : ilike(cards.firstName, `${name}%`)))
    .orderBy(sql`${cards.lastStampedAt} desc nulls last`)
    .limit(limit);
}

/**
 * Hand over one banked reward. With `reward` set, the first banked reward with that label
 * is used; otherwise the oldest banked reward.
 */
export async function redeemReward(db: Db, shopId: string, cardId: string, who: Actor, now: Date = new Date(), reward?: string): Promise<MutationResult> {
  return db.transaction(async (tx) => {
    const { card } = await lockCard(tx, shopId, cardId);
    const idx = reward === undefined ? (card.pendingRewards.length ? 0 : -1) : card.pendingRewards.indexOf(reward);
    if (idx < 0) throw new NoRewardAvailable();
    // Rewards are the reason to sign up: no confirmed number or email, no free coffee.
    if (!canRedeem(card)) throw new EmailRequired();
    const label = card.pendingRewards[idx];
    const remaining = [...card.pendingRewards.slice(0, idx), ...card.pendingRewards.slice(idx + 1)];
    const [updated] = await tx.update(cards).set({ pendingRewards: remaining, updatedAt: now }).where(eq(cards.id, cardId)).returning();
    const evs = await appendEvents(tx, [{ shopId, cardId, type: "redeem", delta: 0, source: who.source, actor: who.actor ?? null, note: label, createdAt: now }]);
    return { card: updated, events: evs, redeemed: label };
  });
}

/**
 * Owner correction. Positive deltas replay the stamp rules one stamp at a time (so bonus tiers
 * and the final reward are banked exactly as if the stamps had been scanned); negative deltas
 * remove progress on the current card, never below zero and never un-banking a reward.
 */
export async function adjustStamps(db: Db, shopId: string, cardId: string, delta: number, note: string, who: Actor, now: Date = new Date()): Promise<MutationResult> {
  if (!Number.isInteger(delta) || delta === 0) throw new Error("delta must be a non-zero integer");
  return db.transaction(async (tx) => {
    const { card, shop } = await lockCard(tx, shopId, cardId);
    let state = { stamps: card.stamps, pendingRewards: card.pendingRewards };
    const earned: string[] = [];
    let applied: number;
    if (delta > 0) {
      for (let i = 0; i < delta; i++) {
        const step = applyStamp(state, shop);
        if (step.earned) earned.push(step.earned);
        state = { stamps: step.stamps, pendingRewards: step.pendingRewards };
      }
      applied = delta;
    } else {
      const next = Math.max(0, card.stamps + delta);
      applied = next - card.stamps;
      state = { ...state, stamps: next };
    }
    const pending: NewEvent[] = [{ shopId, cardId, type: "adjust", delta: applied, source: who.source, actor: who.actor ?? null, note, createdAt: now }];
    for (const label of earned) pending.push(rewardEvent(shopId, cardId, who, label, now));
    const [updated] = await tx.update(cards).set({ stamps: state.stamps, pendingRewards: state.pendingRewards, updatedAt: now }).where(eq(cards.id, cardId)).returning();
    const evs = await appendEvents(tx, pending);
    return { card: updated, events: evs, rewardEarned: earned.length > 0, rewardsEarned: earned };
  });
}

/**
 * Empty a card: no stamps, no banked rewards. Only the landing-page demo café uses this, so visitors
 * can run the stamp-to-reward story again. Logged as an "adjust" like any other correction.
 */
export async function resetCard(db: Db, shopId: string, cardId: string, who: Actor, now: Date = new Date()): Promise<MutationResult> {
  return db.transaction(async (tx) => {
    const { card } = await lockCard(tx, shopId, cardId);
    const [updated] = await tx.update(cards).set({ stamps: 0, pendingRewards: [], lastStampedAt: null, updatedAt: now }).where(eq(cards.id, cardId)).returning();
    const evs = await appendEvents(tx, [{ shopId, cardId, type: "adjust", delta: -card.stamps, source: who.source, actor: who.actor ?? null, note: "Demo reset", createdAt: now }]);
    return { card: updated, events: evs };
  });
}
