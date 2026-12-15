import { getEnv, type Env } from "@/lib/env";

/** Holds the key of a /start design saved just before a Google sign-in. */
export const PENDING_DRAFT_COOKIE = "perk_draft";

/** "Continue with Google" shows only once both OAuth values are set. */
export function googleSignInEnabled(env: Pick<Env, "AUTH_GOOGLE_ID" | "AUTH_GOOGLE_SECRET"> = getEnv()): boolean {
  return Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);
}
