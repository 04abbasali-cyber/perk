"use server";

import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db/client";
import { getShopBySlug } from "@/lib/db/queries/shops";
import { lookupCard, redeemReward, searchCardsByName, stampCard, undoLastStamp } from "@/lib/domain/cards";
import { RecentlyStamped, isDomainError } from "@/lib/domain/errors";
import { STAFF_PIN_SHOP_LIMIT, checkRateLimit, isRateLimited, staffPinFailKey } from "@/lib/security/rate-limit";
import { scheduleWalletUpdate } from "@/lib/wallet";
import { clientIp, grantStaffAccess, hasStaffAccess, revokeStaffAccess } from "@/lib/staff/auth";
import { toCardView, type CardView, type CardViewExtra } from "@/lib/staff/card-view";
import { cardQrIsCurrent, parseCardQr } from "@/lib/security/card-tokens";
import { resolveCard } from "@/lib/db/queries/cards";
import type { Card, Shop } from "@/lib/db/schema";
import { giveExtra, liveOffer } from "@/lib/domain/offers";
import { track } from "@/lib/analytics";
import { shopBillingState } from "@/lib/billing/stripe";
import { isPaused, PAUSED_STAFF_MESSAGE } from "@/lib/billing/state";

export type ActionResult = CardView | { error: string; recentAt?: string };
export type NameMatch = { id: string; firstName: string; shortCode: string; stamps: number; /** Last four digits of the saved number, if any. */ phoneLast4: string | null };
export type PinState = { error?: string };

async function requireStaffShop(slug: string): Promise<Shop> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) throw new Error("Shop not found");
  if (!(await hasStaffAccess(shop))) throw new Error("Staff access required");
  return shop;
}

async function cardView(shop: Shop, card: Card, extra: CardViewExtra = {}): Promise<CardView> {
  return toCardView(shop, card, extra, await liveOffer(db, card));
}

export async function enterStaffPin(slug: string, _prev: PinState, formData: FormData): Promise<PinState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  // Per café, across all networks: guessing from many phones still locks staff mode for the hour.
  if (await isRateLimited(db, staffPinFailKey(shop.id), STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs)) {
    return { error: "Staff mode is locked after too many wrong PINs. Try again in an hour, or ask the owner for a new PIN." };
  }
  const rl = await checkRateLimit(db, `pin:${await clientIp()}`, 10, 15 * 60_000);
  if (!rl.allowed) return { error: "Too many attempts. Wait 15 minutes and try again." };
  const pin = String(formData.get("pin") ?? "").replace(/\D/g, "");
  const a = Buffer.from(pin);
  const b = Buffer.from(shop.staffPin);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await checkRateLimit(db, staffPinFailKey(shop.id), STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs);
    return { error: "That PIN isn't right." };
  }
  await grantStaffAccess(shop);
  return {};
}

export async function leaveStaffMode(slug: string): Promise<void> {
  const shop = await getShopBySlug(db, slug);
  if (shop) await revokeStaffAccess(shop);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A scanned card QR or a typed card code. */
export async function staffLookup(slug: string, scannedOrTyped: string): Promise<ActionResult> {
  const shop = await requireStaffShop(slug);
  const qr = parseCardQr(scannedOrTyped);
  if (qr) {
    const card = await lookupCard(db, shop.id, qr.shortCode);
    if (!card) return { error: "No card found for that QR." };
    // The QR changes with every stamp, so an old screenshot of someone's card stops working.
    if (!cardQrIsCurrent(card, qr.sig)) return { error: "This QR is out of date, probably a screenshot. Ask them to open the card in their wallet, or type the code under the QR." };
    return cardView(shop, (await resolveCard(db, shop.id, card.id)) ?? card);
  }
  // Cards from before the rotating QR carried the bare card id: no longer accepted from the camera.
  if (UUID_RE.test(scannedOrTyped.trim())) return { error: "This is an old card QR. Type the code under the QR instead; their card updates after this stamp." };
  const card = await lookupCard(db, shop.id, scannedOrTyped);
  if (!card) return { error: "No card found for that code." };
  return cardView(shop, (await resolveCard(db, shop.id, card.id)) ?? card);
}

/** A customer picked from the name search. */
export async function staffOpenCard(slug: string, cardId: string): Promise<ActionResult> {
  const shop = await requireStaffShop(slug);
  const card = await resolveCard(db, shop.id, cardId);
  if (!card) return { error: "No card found." };
  return cardView(shop, card);
}

/** Name or number search for customers who forgot their phone. Returns first name, code and the number's last four only. */
export async function staffSearch(slug: string, q: string): Promise<NameMatch[]> {
  const shop = await requireStaffShop(slug);
  const rows = await searchCardsByName(db, shop.id, q);
  return rows.map((c) => ({ id: c.id, firstName: c.firstName ?? "", shortCode: c.shortCode, stamps: c.stamps, phoneLast4: c.phone ? c.phone.slice(-4) : null }));
}

/** `confirmed` is true once staff tapped "add another" after the recent-stamp warning. */
export async function staffStamp(slug: string, cardId: string, confirmed = false): Promise<ActionResult> {
  const shop = await requireStaffShop(slug);
  if (isPaused(shopBillingState(shop))) return { error: PAUSED_STAFF_MESSAGE };
  try {
    const r = await stampCard(db, shop.id, cardId, { source: "barista_scan", actor: "staff" }, new Date(), { confirmRecent: confirmed });
    if (!r.duplicate) {
      scheduleWalletUpdate(shop, r.card);
      track("card_stamped", { reward_earned: r.rewardEarned, reward: r.rewardsEarned?.[0] ?? null, doubled: !!r.doubled }, { shopSlug: slug });
    }
    return cardView(shop, r.card, { duplicate: r.duplicate, rewardEarned: r.rewardEarned, rewardsEarned: r.rewardsEarned, doubled: r.doubled });
  } catch (e) {
    if (e instanceof RecentlyStamped) return { error: e.message, recentAt: e.lastAt.toISOString() };
    if (isDomainError(e)) return { error: e.message };
    throw e;
  }
}

export async function staffUndo(slug: string, cardId: string): Promise<ActionResult> {
  const shop = await requireStaffShop(slug);
  try {
    const r = await undoLastStamp(db, shop.id, cardId, { source: "barista_scan", actor: "staff" });
    scheduleWalletUpdate(shop, r.card);
    track("stamp_undone", {}, { shopSlug: slug });
    return cardView(shop, r.card);
  } catch (e) {
    if (isDomainError(e)) return { error: e.message };
    throw e;
  }
}

/** The free extra from the running offer, once per customer. */
export async function staffGiveExtra(slug: string, cardId: string): Promise<ActionResult> {
  const shop = await requireStaffShop(slug);
  try {
    const r = await giveExtra(db, shop.id, cardId);
    scheduleWalletUpdate(shop, r.card);
    track("offer_used", { kind: r.offer.kind }, { shopSlug: slug });
    return cardView(shop, r.card, { extraGiven: r.offer.text });
  } catch (e) {
    if (isDomainError(e)) return { error: e.message };
    throw e;
  }
}

/** Hand over one banked reward; `reward` picks which label when several kinds are banked. */
export async function staffRedeem(slug: string, cardId: string, reward?: string): Promise<ActionResult> {
  const shop = await requireStaffShop(slug);
  try {
    const r = await redeemReward(db, shop.id, cardId, { source: "barista_scan", actor: "staff" }, new Date(), reward);
    scheduleWalletUpdate(shop, r.card);
    track("reward_redeemed", { reward: r.redeemed ?? null }, { shopSlug: slug });
    return cardView(shop, r.card, { redeemed: r.redeemed });
  } catch (e) {
    if (isDomainError(e)) return { error: e.message };
    throw e;
  }
}
