"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { getCard, setCardEmail } from "@/lib/db/queries/cards";
import { joinCard } from "@/lib/domain/cards";
import { consentWording } from "@/lib/domain/consent";
import { maskEmail, parseJoinForm, type JoinFieldErrors } from "@/lib/validation/join";
import { readCardCookie, setCardCookie } from "@/lib/cookies/card-cookie";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sendCardLinkEmail } from "@/lib/email/send";
import { getEnv } from "@/lib/env";
import { track } from "@/lib/analytics";
import { z } from "zod";

async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

/**
 * The visitor's existing card for this shop (cookie). New cards are only made through the sign-up form
 * (joinShop), so without a card this sends the visitor back to it.
 */
export async function getOrCreateCard(slug: string): Promise<{ cardId: string; shopId: string; reused: boolean }> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) redirect("/");
  const existing = await readCardCookie(shop.id);
  if (existing && (await getCard(db, shop.id, existing))) {
    await setCardCookie(shop.id, existing);
    return { cardId: existing, shopId: shop.id, reused: true };
  }
  redirect(`/${slug}`);
}

export type JoinState = {
  errors?: JoinFieldErrors;
  /** Form-level problem (rate limit, email failure). */
  error?: string;
  /** Set when the email already had a card: we emailed its link to this (masked) address. */
  sentTo?: string;
  /** Echo of what was typed, so a failed submit doesn't wipe the form. */
  values?: { firstName: string; email: string; birthMonth: string; birthDay: string; marketing: boolean };
};

/** Sign-up form: create the card (or email the existing one's link), then open the chosen wallet. */
export async function joinShop(slug: string, then: string | undefined, token: string | undefined, _prev: JoinState, formData: FormData): Promise<JoinState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) redirect("/");
  // This phone already has a card here (e.g. the form was left open in another tab): open that one
  // rather than making a second card that would sit next to it in the wallet.
  const already = await readCardCookie(shop.id);
  if (already && (await getCard(db, shop.id, already))) {
    const p = String(formData.get("platform") ?? "web");
    redirect(afterUrl(slug, already, then, token, cardUrl(slug, already, p === "apple" || p === "google" ? p : "web")));
  }
  const values = {
    firstName: String(formData.get("firstName") ?? ""),
    email: String(formData.get("email") ?? ""),
    birthMonth: String(formData.get("birthMonth") ?? ""),
    birthDay: String(formData.get("birthDay") ?? ""),
    marketing: formData.get("marketing") === "on",
  };
  const parsed = parseJoinForm(formData);
  if (!parsed.ok) return { errors: parsed.errors, values };
  const f = parsed.data;

  const rl = await checkRateLimit(db, `card_create:${await clientIp()}`, 30, 60 * 60_000);
  if (!rl.allowed) return { error: "Too many sign-ups from this network. Try again later.", values };

  const r = await joinCard(db, shop.id, {
    firstName: f.firstName,
    email: f.email,
    birthMonth: f.birthMonth,
    birthDay: f.birthDay,
    marketingOptIn: f.marketingOptIn,
    wording: { terms: consentWording("terms", shop.name), marketing: consentWording("marketing", shop.name) },
  });

  if (r.status === "existing") {
    // Never hand an existing card to whoever typed the email: send the link to the inbox instead.
    const lim = await checkRateLimit(db, `backup:${r.card.id}`, 3, 60 * 60_000);
    if (lim.allowed) {
      try {
        await sendCardLinkEmail(f.email, publicShop(shop), `${getEnv().NEXT_PUBLIC_APP_URL}/${shop.slug}/card/${r.card.id}`);
      } catch (e) {
        console.error("[email] existing-card link failed", e);
        return { error: "You already have a card here, but we couldn't email the link. Try again in a minute.", values };
      }
    }
    track("card_join_existing", {}, { shopSlug: slug });
    return { sentTo: maskEmail(f.email) };
  }

  await setCardCookie(shop.id, r.card.id);
  track("card_issued", { platform: f.platform, reused: false, marketing_opt_in: f.marketingOptIn }, { shopSlug: slug });
  redirect(afterUrl(slug, r.card.id, then, token, cardUrl(slug, r.card.id, f.platform)));
}

/**
 * Where to land after choosing a wallet: the web card, which then opens the pass. Going straight to the
 * .pkpass left Safari on the form with "Creating your card…" once the Add Pass sheet closed; landing on
 * the card means the customer sees their card either way.
 */
function cardUrl(slug: string, cardId: string, platform: "apple" | "google" | "web"): string {
  return platform === "web" ? `/${slug}/card/${cardId}` : `/${slug}/card/${cardId}?add=${platform}`;
}

function afterUrl(slug: string, cardId: string, then: string | undefined, token: string | undefined, fallback: string): string {
  if (then === "scan" && token) return `/${slug}/scan?t=${encodeURIComponent(token)}&card=${cardId}`;
  return fallback;
}

async function issue(slug: string, platform: "apple" | "google" | "web"): Promise<string> {
  const { cardId, reused } = await getOrCreateCard(slug);
  track("card_issued", { platform, reused }, { shopSlug: slug });
  return cardId;
}

export async function issueApple(slug: string, then?: string, token?: string): Promise<void> {
  const cardId = await issue(slug, "apple");
  redirect(afterUrl(slug, cardId, then, token, cardUrl(slug, cardId, "apple")));
}

export async function issueGoogle(slug: string, then?: string, token?: string): Promise<void> {
  const cardId = await issue(slug, "google");
  redirect(afterUrl(slug, cardId, then, token, cardUrl(slug, cardId, "google")));
}

export async function issueWeb(slug: string, then?: string, token?: string): Promise<void> {
  const cardId = await issue(slug, "web");
  redirect(afterUrl(slug, cardId, then, token, `/${slug}/card/${cardId}`));
}

/** Called from the web card page on mount when the cookie is missing (e.g. opened from the pass back-link). */
export async function claimCardCookie(slug: string, cardId: string): Promise<void> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return;
  if (await getCard(db, shop.id, cardId)) await setCardCookie(shop.id, cardId);
}

export type BackupState = { ok?: boolean; error?: string };

export async function backupCardEmail(slug: string, cardId: string, _prev: BackupState, formData: FormData): Promise<BackupState> {
  const parsed = z.string().email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: "Enter a valid email address." };
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await getCard(db, shop.id, cardId);
  if (!card) return { error: "Card not found." };
  const rl = await checkRateLimit(db, `backup:${cardId}`, 3, 60 * 60_000);
  if (!rl.allowed) return { error: "Too many emails sent for this card. Try again later." };
  try {
    await setCardEmail(db, shop.id, cardId, parsed.data);
  } catch (e) {
    if ((e as { code?: string; cause?: { code?: string } })?.code === "23505" || (e as { cause?: { code?: string } })?.cause?.code === "23505") {
      return { error: "That email is already linked to another card here." };
    }
    throw e;
  }
  try {
    await sendCardLinkEmail(parsed.data, publicShop(shop), `${getEnv().NEXT_PUBLIC_APP_URL}/${shop.slug}/card/${cardId}`);
  } catch (e) {
    console.error("[email] backup failed", e);
    return { error: "We saved your email but couldn't send the link. Try again in a minute." };
  }
  track("card_email_backup", {}, { shopSlug: shop.slug });
  return { ok: true };
}
