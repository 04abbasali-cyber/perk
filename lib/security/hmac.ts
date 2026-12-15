import { createHmac, timingSafeEqual } from "node:crypto";
import type { Shop } from "@/lib/db/schema";

function hmac(secret: string, message: string): Buffer {
  return createHmac("sha256", secret).update(message).digest();
}

/** Token embedded in a shop's printed "scan to stamp" QR. */
export function signScanToken(qrSecret: string, slug: string): string {
  return hmac(qrSecret, `scan:${slug}`).toString("base64url");
}

export function verifyScanToken(qrSecret: string, slug: string, token: string): boolean {
  if (typeof token !== "string" || token.length === 0) return false;
  let given: Buffer;
  try {
    given = Buffer.from(token, "base64url");
  } catch {
    return false;
  }
  const expected = hmac(qrSecret, `scan:${slug}`);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export function buildScanUrl(appUrl: string, shop: Pick<Shop, "slug" | "qrSecret">): string {
  return `${appUrl}/${shop.slug}/scan?t=${signScanToken(shop.qrSecret, shop.slug)}`;
}

/** How often the counter screen's code changes, and how many past codes still work (scan delay). */
export const COUNTER_TOKEN_MS = 30_000;
const COUNTER_GRACE_WINDOWS = 2;

/** Code for the counter screen right now: `c<window>.<sig>`. */
export function signCounterToken(qrSecret: string, slug: string, now: Date = new Date()): string {
  const w = Math.floor(now.getTime() / COUNTER_TOKEN_MS);
  return `c${w}.${hmac(qrSecret, `counter:${slug}:${w}`).toString("base64url")}`;
}

/** True for a counter-screen code from the last minute or so. */
export function verifyCounterToken(qrSecret: string, slug: string, token: string, now: Date = new Date()): boolean {
  const m = /^c(\d+)\.([A-Za-z0-9_-]+)$/.exec(token ?? "");
  if (!m) return false;
  const w = Number(m[1]);
  const current = Math.floor(now.getTime() / COUNTER_TOKEN_MS);
  if (w > current || current - w > COUNTER_GRACE_WINDOWS) return false;
  const given = Buffer.from(m[2], "base64url");
  const expected = hmac(qrSecret, `counter:${slug}:${w}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Whether a scanned self-stamp code is valid for this shop's counter QR setting. */
export function verifyShopScan(shop: Pick<Shop, "slug" | "qrSecret" | "counterQr">, token: string, now: Date = new Date()): boolean {
  if (verifyCounterToken(shop.qrSecret, shop.slug, token, now)) return true;
  return shop.counterQr === "printed" && verifyScanToken(shop.qrSecret, shop.slug, token);
}
