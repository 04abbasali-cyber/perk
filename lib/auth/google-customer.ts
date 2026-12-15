import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * "Continue with Google" for customers. Separate from owner sign-in (Auth.js): it only asks Google
 * for a verified email and first name, then hands over or creates a stamp card. No account, no session.
 */

export const GOOGLE_CALLBACK_PATH = "/api/customer/google/callback";
export const GOOGLE_NONCE_COOKIE = "perk_gnonce";

export const GOOGLE_INTENTS = ["join", "finish", "open"] as const;
export type GoogleIntent = {
  /** join: new card (or theirs, if the email has one). finish: add details to this phone's card. open: prove a card is theirs. */
  do: (typeof GOOGLE_INTENTS)[number];
  slug: string;
  card?: string;
  platform?: "apple" | "google" | "web";
  then?: string;
  t?: string;
};
export type GoogleProfile = { email: string; firstName: string | null };

function mac(secret: string, nonce: string, body: string): Buffer {
  return createHmac("sha256", secret).update(`gstate:${nonce}:${body}`).digest();
}

/** OAuth state: the intent plus a signature bound to the nonce cookie, so it can't be replayed elsewhere. */
export function signGoogleState(intent: GoogleIntent, nonce: string, secret: string): string {
  const body = Buffer.from(JSON.stringify(intent)).toString("base64url");
  return `${body}.${mac(secret, nonce, body).toString("base64url")}`;
}

export function readGoogleState(state: string | null, nonce: string | undefined, secret: string): GoogleIntent | null {
  if (!state || !nonce) return null;
  const [body, sig, extra] = state.split(".");
  if (!body || !sig || extra !== undefined || !/^[A-Za-z0-9_-]+$/.test(sig)) return null;
  const given = Buffer.from(sig, "base64url");
  const want = mac(secret, nonce, body);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const intent = JSON.parse(Buffer.from(body, "base64url").toString()) as GoogleIntent;
    return (GOOGLE_INTENTS as readonly string[]).includes(intent.do) && typeof intent.slug === "string" ? intent : null;
  } catch {
    return null;
  }
}

export function googleAuthUrl(opts: { clientId: string; appUrl: string; state: string }): string {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", opts.clientId);
  u.searchParams.set("redirect_uri", `${opts.appUrl}${GOOGLE_CALLBACK_PATH}`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "openid email profile");
  u.searchParams.set("state", opts.state);
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

export class GoogleSignInFailed extends Error {}

/**
 * Swap the code for Google's ID token. The token comes straight from Google over TLS, so its claims
 * are trusted as-is (OpenID Connect allows this); we still check who it was issued to and that the
 * email is verified.
 */
export async function exchangeGoogleCode(opts: {
  code: string;
  clientId: string;
  clientSecret: string;
  appUrl: string;
  fetchImpl?: typeof fetch;
  now?: Date;
}): Promise<GoogleProfile> {
  const res = await (opts.fetchImpl ?? fetch)("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: opts.code,
      client_id: opts.clientId,
      client_secret: opts.clientSecret,
      redirect_uri: `${opts.appUrl}${GOOGLE_CALLBACK_PATH}`,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new GoogleSignInFailed(`token endpoint ${res.status}`);
  const { id_token } = (await res.json()) as { id_token?: string };
  const payload = id_token?.split(".")[1];
  if (!payload) throw new GoogleSignInFailed("no id_token");
  const c = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
    iss?: string; aud?: string; exp?: number; email?: string; email_verified?: boolean; given_name?: string; name?: string;
  };
  if (c.iss !== "https://accounts.google.com" && c.iss !== "accounts.google.com") throw new GoogleSignInFailed("issuer");
  if (c.aud !== opts.clientId) throw new GoogleSignInFailed("audience");
  if (!c.exp || c.exp * 1000 < (opts.now ?? new Date()).getTime()) throw new GoogleSignInFailed("expired");
  if (!c.email || c.email_verified !== true) throw new GoogleSignInFailed("email not verified");
  const firstName = (c.given_name ?? c.name?.split(" ")[0] ?? "").trim().slice(0, 40) || null;
  return { email: c.email.trim().toLowerCase(), firstName };
}
