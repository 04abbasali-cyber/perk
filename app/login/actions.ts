"use server";

import { z } from "zod";
import { signIn } from "@/lib/auth/config";
import { db } from "@/lib/db/client";
import { assertLoginAllowed } from "@/lib/auth/helpers";
import { isDomainError } from "@/lib/domain/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/staff/auth";

export type LoginState = { error?: string };

export async function requestMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = z.string().email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: "Enter a valid email address." };
  // Per network as well as per address, so nobody can mail sign-in links to a list of strangers.
  const ip = await checkRateLimit(db, `login_ip:${await clientIp()}`, 15, 60 * 60_000);
  if (!ip.allowed) return { error: "Too many sign-in emails from this network. Try again in an hour." };
  try {
    await assertLoginAllowed(db, parsed.data);
  } catch (e) {
    if (isDomainError(e)) return { error: e.message };
    throw e;
  }
  await signIn("resend", { email: parsed.data, redirectTo: "/dashboard" });
  return {};
}

/** Owners without a café yet land on /onboarding from the dashboard. */
export async function signInWithGoogle(): Promise<void> {
  await signIn("google", { redirectTo: "/dashboard" });
}
