import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";

/**
 * Signed values that tie a stamp card to one phone:
 * - the card cookie (`<cardId>.<sig>`), so a card id alone can't be turned into a cookie;
 * - the card QR (`PL1.<shortCode>.<sig>`), whose signature changes with every stamp so an old
 *   screenshot stops working once the card has been stamped again;
 * - the emailed link that opens a card on a new phone (`<expires>.<nonce>.<sig>`), single use.
 */

function sign(purpose: string, message: string): Buffer {
  return createHmac("sha256", getEnv().AUTH_SECRET).update(`${purpose}:${message}`).digest();
}

function same(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

function fromB64(s: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  return Buffer.from(s, "base64url");
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// --- Card cookie ---

export function signCardCookie(cardId: string): string {
  return `${cardId}.${sign("cookie", cardId).toString("base64url")}`;
}

/** The card id, or null for a missing, unsigned or tampered cookie. */
export function verifyCardCookie(value: string | undefined): string | null {
  if (!value) return null;
  const [id, sig, extra] = value.split(".");
  if (extra !== undefined || !id || !sig || !UUID_RE.test(id)) return null;
  const given = fromB64(sig);
  return given && same(given, sign("cookie", id)) ? id : null;
}

// --- Card QR ---

const QR_PREFIX = "PL1";
const QR_SIG_BYTES = 12;

type QrCard = { id: string; shortCode: string; lastStampedAt: Date | null };

function qrSig(card: Pick<QrCard, "id" | "lastStampedAt">): Buffer {
  return sign("qr", `${card.id}:${card.lastStampedAt?.getTime() ?? 0}`).subarray(0, QR_SIG_BYTES);
}

/** What the card's QR encodes. Changes after every stamp. */
export function cardQrValue(card: QrCard): string {
  return `${QR_PREFIX}.${card.shortCode}.${qrSig(card).toString("base64url")}`;
}

/** Splits a scanned card QR; null when the text isn't one. */
export function parseCardQr(raw: string): { shortCode: string; sig: string } | null {
  const parts = raw.trim().split(".");
  if (parts.length !== 3 || parts[0] !== QR_PREFIX || !parts[1] || !parts[2]) return null;
  return { shortCode: parts[1], sig: parts[2] };
}

export function cardQrIsCurrent(card: Pick<QrCard, "id" | "lastStampedAt">, sig: string): boolean {
  const given = fromB64(sig);
  return !!given && same(given, qrSig(card));
}

// --- Emailed "open on this phone" link ---

export const OPEN_LINK_TTL_MS = 24 * 60 * 60_000;

/** Signed over the address it's sent to, so changing the card's email voids older links. */
export function signOpenToken(cardId: string, email: string, now: Date = new Date()): string {
  const exp = now.getTime() + OPEN_LINK_TTL_MS;
  const nonce = randomBytes(12).toString("base64url");
  return `${exp}.${nonce}.${sign("open", `${cardId}:${email}:${exp}:${nonce}`).toString("base64url")}`;
}

/** The token's nonce (to mark it used) when it's genuine and unexpired for this card. */
export function verifyOpenToken(cardId: string, email: string, token: string, now: Date = new Date()): { nonce: string } | null {
  const [expRaw, nonce, sig, extra] = token.split(".");
  if (extra !== undefined || !expRaw || !nonce || !sig || !/^\d+$/.test(expRaw)) return null;
  const exp = Number(expRaw);
  if (exp < now.getTime()) return null;
  const given = fromB64(sig);
  return given && same(given, sign("open", `${cardId}:${email}:${exp}:${nonce}`)) ? { nonce } : null;
}

// --- Link on the back of the pass ---

function passLinkSig(card: Pick<QrCard, "id" | "lastStampedAt">): Buffer {
  return sign("passlink", `${card.id}:${card.lastStampedAt?.getTime() ?? 0}`).subarray(0, 16);
}

/**
 * "Open my card" on the pass. Carries a key so the owner gets in from whichever browser Wallet opens,
 * and the key changes with every stamp, so a copied link stops working after the next visit.
 */
export function cardPassLink(appUrl: string, slug: string, card: Pick<QrCard, "id" | "lastStampedAt">): string {
  return `${appUrl}/${slug}/card/${card.id}?k=${passLinkSig(card).toString("base64url")}`;
}

export function passLinkKeyIsCurrent(card: Pick<QrCard, "id" | "lastStampedAt">, key: string): boolean {
  const given = fromB64(key);
  return !!given && same(given, passLinkSig(card));
}
