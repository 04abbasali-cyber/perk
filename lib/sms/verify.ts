import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";

/**
 * The texted 6-digit code that proves a customer owns a number. Twilio Verify sends and checks it (it
 * keeps the code, expiry and attempt limits). Without Twilio, outside production, a dry run prints the
 * code to the server log instead, so the whole flow works on a laptop.
 */

export class SmsNotConfigured extends Error {
  constructor() { super("Texting isn't set up"); }
}

/** Twilio said no: too many attempts, a number it won't text, and so on. `message` is safe to show. */
export class SmsRefused extends Error {}

function twilio() {
  const e = getEnv();
  return e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_VERIFY_SERVICE_SID
    ? { sid: e.TWILIO_ACCOUNT_SID, token: e.TWILIO_AUTH_TOKEN, service: e.TWILIO_VERIFY_SERVICE_SID }
    : null;
}

function dryRun(): boolean {
  const e = getEnv();
  if (e.SMS_DRY_RUN === "1" || e.SMS_DRY_RUN === "true") return true;
  return !twilio() && process.env.NODE_ENV !== "production";
}

/** Codes go to the server log, not to phones. */
export function smsTestMode(): boolean {
  return dryRun();
}

/** Whether cards can ask for a phone number at all (real texts, or the dry run). */
export function smsEnabled(): boolean {
  return dryRun() || !!twilio();
}

/** Dry run: a code derived from the number and a 10-minute window, so it needs no storage. */
function dryCode(phone: string, window: number): string {
  const n = createHmac("sha256", getEnv().AUTH_SECRET).update(`sms:${phone}:${window}`).digest().readUInt32BE(0);
  return String(n % 1_000_000).padStart(6, "0");
}
const WINDOW_MS = 10 * 60_000;

async function call(path: string, body: Record<string, string>): Promise<{ status: number; json: Record<string, unknown> }> {
  const t = twilio()!;
  const res = await fetch(`https://verify.twilio.com/v2/Services/${t.service}/${path}`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${t.sid}:${t.token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, json };
}

/** Twilio error codes worth telling the customer about. https://www.twilio.com/docs/api/errors */
function refusal(code: unknown): string | null {
  switch (Number(code)) {
    case 60200: return "That number doesn't look right. Check it and try again.";
    case 60203: return "We've sent a few codes to that number already. Try again in 10 minutes.";
    case 60202: return "Too many wrong codes. Ask for a new one in 10 minutes.";
    case 60205: return "That number can't get texts. Try a mobile number.";
    case 60410: case 60605: return "We can't text that number. Try another one.";
    default: return null;
  }
}

/** Text a code to `phone` (E.164). */
export async function sendCode(phone: string): Promise<void> {
  if (dryRun()) {
    console.info(`[sms] dry run: code for ${phone} is ${dryCode(phone, Math.floor(Date.now() / WINDOW_MS))}`);
    return;
  }
  if (!twilio()) throw new SmsNotConfigured();
  const r = await call("Verifications", { To: phone, Channel: "sms" });
  if (r.status >= 400) {
    const msg = refusal(r.json.code);
    if (msg) throw new SmsRefused(msg);
    throw new Error(`Twilio Verify send failed: ${r.status} ${JSON.stringify(r.json)}`);
  }
}

/** True when `code` is the one texted to `phone`. A code works once. */
export async function checkCode(phone: string, code: string): Promise<boolean> {
  if (dryRun()) {
    const now = Math.floor(Date.now() / WINDOW_MS);
    return [now, now - 1].some((w) => {
      const want = Buffer.from(dryCode(phone, w));
      const got = Buffer.from(code);
      return want.length === got.length && timingSafeEqual(want, got);
    });
  }
  if (!twilio()) throw new SmsNotConfigured();
  const r = await call("VerificationCheck", { To: phone, Code: code });
  // 404: no pending code (expired, already used, or never sent).
  if (r.status === 404) return false;
  if (r.status >= 400) {
    const msg = refusal(r.json.code);
    if (msg) throw new SmsRefused(msg);
    throw new Error(`Twilio Verify check failed: ${r.status} ${JSON.stringify(r.json)}`);
  }
  return r.json.status === "approved";
}

/** Test hook: the code the dry run would accept right now. */
export function dryRunCodeFor(phone: string, at: number = Date.now()): string {
  return dryCode(phone, Math.floor(at / WINDOW_MS));
}
