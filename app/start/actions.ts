"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { signIn } from "@/lib/auth/config";
import { getOwnerEmail } from "@/lib/auth/session";
import { assertLoginAllowed } from "@/lib/auth/helpers";
import { canCreateShop } from "@/lib/auth/signup";
import { createShopForOwner, getShopForOwnerEmail } from "@/lib/db/queries/shops";
import { deleteDraft, isSlugTaken, saveDraft } from "@/lib/db/queries/drafts";
import { isDomainError } from "@/lib/domain/errors";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/staff/auth";
import { isValidSlug } from "@/lib/slug";
import { fieldErrors, formToObject, onboardingSchema, SETUP_KEYS, type FieldErrors } from "@/lib/validation/shop";
import { isStorageConfigured, uploadLogo } from "@/lib/storage/logos";
import { track } from "@/lib/analytics";

export type SlugCheck = { ok: boolean; message?: string };

/** Live check for the café link on the /start flow. */
export async function checkSlug(raw: string): Promise<SlugCheck> {
  const slug = raw.trim().toLowerCase();
  if (!isValidSlug(slug)) return { ok: false, message: "Use 3–40 lowercase letters, numbers or dashes." };
  const rl = await checkRateLimit(db, `slug:${await clientIp()}`, 120, 10 * 60_000);
  if (!rl.allowed) return { ok: true };
  if (await isSlugTaken(db, slug)) return { ok: false, message: "That link is taken. Try adding your neighbourhood." };
  return { ok: true };
}

export type FlowState = { errors?: FieldErrors; sentTo?: string };

/** Last step for visitors: keep the design against their email and send the sign-in link. */
export async function saveDraftAndSendLink(_prev: FlowState, formData: FormData): Promise<FlowState> {
  const values = formToObject(formData, SETUP_KEYS);
  const parsed = onboardingSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const email = z.string().email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { errors: { email: "Enter a valid email address." } };
  if (await isSlugTaken(db, parsed.data.slug)) return { errors: { slug: "That link was just taken. Pick another." } };

  const rl = await checkRateLimit(db, `draft:${await clientIp()}`, 10, 60 * 60_000);
  if (!rl.allowed) return { errors: { email: "Too many tries from this network. Wait a bit and try again." } };
  try {
    await assertLoginAllowed(db, email.data);
  } catch (e) {
    if (isDomainError(e)) return { errors: { email: e.message } };
    throw e;
  }
  const { name, brandColor, stampStyle, pattern, stampLook, stampColor, stampsRequired, rewardText, welcomeStamps, slug, stampMode } = parsed.data;
  await saveDraft(db, email.data, { name, brandColor, stampStyle, pattern, stampLook, stampColor, stampsRequired, rewardText, welcomeStamps, slug, stampMode });
  await signIn("resend", { email: email.data, redirectTo: "/onboarding", redirect: false });
  track("design_saved", { stamps: stampsRequired, style: stampStyle, pattern, look: stampLook }, { shopSlug: slug, distinctId: email.data });
  return { sentTo: email.data };
}

/** Last step once signed in: create the café from the design. */
export async function createShopFromFlow(_prev: FlowState, formData: FormData): Promise<FlowState> {
  const email = await getOwnerEmail();
  if (!email) redirect("/login?next=/onboarding");
  if (await getShopForOwnerEmail(db, email)) redirect("/dashboard");
  if (!canCreateShop(email)) redirect("/onboarding");

  const values = formToObject(formData, SETUP_KEYS);
  const parsed = onboardingSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  let logoUrl: string | undefined;
  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0) {
    if (!isStorageConfigured()) return { errors: { logo: "Logo uploads aren't switched on yet. Skip it for now; you can add one in Settings." } };
    try {
      logoUrl = await uploadLogo(parsed.data.slug, logo);
    } catch (e) {
      return { errors: { logo: e instanceof Error ? e.message : "Upload failed" } };
    }
  }
  try {
    await createShopForOwner(db, email, { ...parsed.data, ...(logoUrl ? { logoUrl } : {}) });
    track("shop_created", { has_logo: !!logoUrl, stamps: parsed.data.stampsRequired }, { shopSlug: parsed.data.slug, distinctId: email });
  } catch (e) {
    if (isDomainError(e)) return { errors: { slug: e.message } };
    throw e;
  }
  await deleteDraft(db, email);
  redirect("/dashboard?welcome=1");
}
