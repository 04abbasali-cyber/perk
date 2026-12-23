"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { getCard, resolveCard, setCardEmail, setCardFirstName } from "@/lib/db/queries/cards";
import { confirmCardEmail, confirmCardPhone, finishCard, foldGuestInto, joinCard, resetCard, stampCard } from "@/lib/domain/cards";
import { isGuestCard } from "@/lib/domain/identity";
import { setOffersOptIn } from "@/lib/domain/offers";
import { checkCode, sendCode, smsTestMode, SmsNotConfigured, SmsRefused } from "@/lib/sms/verify";
import { formatPhone, maskPhone, parseCode, parsePhone } from "@/lib/validation/phone";
import { DEMO_SHOP_SLUG } from "@/lib/site";
import { scheduleWalletUpdate } from "@/lib/wallet";
import { consentWording } from "@/lib/domain/consent";
import { maskEmail, parseJoinForm, type JoinFieldErrors } from "@/lib/validation/join";
import { holdsCard, readCardCookie, setCardCookie } from "@/lib/cookies/card-cookie";
import { walletRegistrations } from "@/lib/db/schema";
import { googlePassSaved } from "@/lib/wallet/google";
import { eq } from "drizzle-orm";
import { signOpenToken, verifyOpenToken, OPEN_LINK_TTL_MS } from "@/lib/security/card-tokens";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { EmailNotConfigured, sendCardLinkEmail } from "@/lib/email/send";
import { getEnv } from "@/lib/env";
import { track } from "@/lib/analytics";
import { shopBillingState } from "@/lib/billing/stripe";
import { isPaused, PAUSED_SIGNUP_MESSAGE } from "@/lib/billing/state";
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
  const held = await readCardCookie(shop.id);
  const existing = held ? await resolveCard(db, shop.id, held) : null;
  if (existing) {
    await setCardCookie(shop.id, existing.id);
    return { cardId: existing.id, shopId: shop.id, reused: true };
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
export async function joinShop(slug: string, _prev: JoinState, formData: FormData): Promise<JoinState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) redirect("/");
  // This phone already has a card here (e.g. the form was left open in another tab): open that one
  // rather than making a second card that would sit next to it in the wallet.
  const heldId = await readCardCookie(shop.id);
  const already = heldId ? await resolveCard(db, shop.id, heldId) : null;
  if (already) {
    const p = String(formData.get("platform") ?? "web");
    redirect(cardUrl(slug, already.id, p === "apple" || p === "google" ? p : "web"));
  }
  const values = {
    firstName: String(formData.get("firstName") ?? ""),
    email: String(formData.get("email") ?? ""),
    birthMonth: String(formData.get("birthMonth") ?? ""),
    birthDay: String(formData.get("birthDay") ?? ""),
    marketing: formData.get("marketing") === "on",
  };
  if (isPaused(shopBillingState(shop))) return { error: PAUSED_SIGNUP_MESSAGE, values };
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
        await sendCardLinkEmail(f.email, publicShop(shop), openLinkUrl(shop.slug, r.card.id, r.card.email ?? f.email));
      } catch (e) {
        console.error("[email] existing-card link failed", e);
        return { error: emailFailMessage(e, "You already have a card here, but we couldn't email the link. Try again in a minute."), values };
      }
    }
    track("card_join_existing", {}, { shopSlug: slug });
    return { sentTo: maskEmail(f.email) };
  }

  await setCardCookie(shop.id, r.card.id);
  track("card_issued", { platform: f.platform, reused: false, marketing_opt_in: f.marketingOptIn }, { shopSlug: slug });
  // Confirm link: tapping it adds the held welcome stamps. A failure here doesn't block the card;
  // the card page offers to send it again.
  try {
    await sendCardLinkEmail(f.email, publicShop(shop), openLinkUrl(slug, r.card.id, f.email), { welcomeStamps: r.card.pendingWelcomeStamps });
  } catch (e) {
    console.error("[email] join confirm failed", e);
  }
  redirect(cardUrl(slug, r.card.id, f.platform));
}

/**
 * Where to land after choosing a wallet: the web card, which then opens the pass. Going straight to the
 * .pkpass left Safari on the form with "Creating your card…" once the Add Pass sheet closed; landing on
 * the card means the customer sees their card either way.
 */
function cardUrl(slug: string, cardId: string, platform: "apple" | "google" | "web"): string {
  return platform === "web" ? `/${slug}/card/${cardId}` : `/${slug}/card/${cardId}?add=${platform}`;
}

async function issue(slug: string, platform: "apple" | "google" | "web"): Promise<string> {
  const { cardId, reused } = await getOrCreateCard(slug);
  track("card_issued", { platform, reused }, { shopSlug: slug });
  return cardId;
}

export async function issueApple(slug: string): Promise<void> {
  redirect(cardUrl(slug, await issue(slug, "apple"), "apple"));
}

export async function issueGoogle(slug: string): Promise<void> {
  redirect(cardUrl(slug, await issue(slug, "google"), "google"));
}

/** Single-use link that opens a card on whichever phone taps it (sent only to the card's email). */
function openLinkUrl(slug: string, cardId: string, email: string): string {
  return `${getEnv().NEXT_PUBLIC_APP_URL}/${slug}/card/${cardId}/open?t=${signOpenToken(cardId, email)}`;
}

export type OpenLinkState = { sentTo?: string; error?: string };

/** What to tell a customer when the email didn't go. */
function emailFailMessage(e: unknown, fallback: string): string {
  return e instanceof EmailNotConfigured ? "This café hasn't switched on email yet, so we couldn't send it. Ask at the counter." : fallback;
}

/** From the locked card page: email the card's owner a link to open it on this phone. */
export async function sendOpenLink(slug: string, cardId: string): Promise<OpenLinkState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await getCard(db, shop.id, cardId);
  if (!card?.email) return { error: "This card has no email saved." };
  const rl = await checkRateLimit(db, `backup:${cardId}`, 3, 60 * 60_000);
  if (!rl.allowed) return { error: "We've sent a few links already. Check your inbox, or try again in an hour." };
  try {
    await sendCardLinkEmail(card.email, publicShop(shop), openLinkUrl(slug, cardId, card.email), { welcomeStamps: card.pendingWelcomeStamps });
  } catch (e) {
    console.error("[email] open link failed", e);
    return { error: emailFailMessage(e, "Couldn't send the email. Try again in a minute.") };
  }
  track("card_open_link_sent", {}, { shopSlug: slug });
  return { sentTo: maskEmail(card.email) };
}

/** The button behind an emailed link: spends the link and moves the card to this phone. */
export async function openCardHere(slug: string, cardId: string, token: string): Promise<void> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) redirect("/");
  const found = await getCard(db, shop.id, cardId);
  const ok = found?.email ? verifyOpenToken(cardId, found.email, token) : null;
  const card = ok ? found : null;
  // Mark the link used (a rate-limit key allowed once), so a forwarded email opens the card only once.
  const fresh = ok && card ? (await checkRateLimit(db, `open:${ok.nonce}`, 1, OPEN_LINK_TTL_MS + 60_000)).allowed : false;
  if (!card || !fresh) redirect(`/${slug}/card/${cardId}/open?expired=1`);
  await setCardCookie(shop.id, cardId);
  // Tapping a link that only went to the card's inbox proves the email; held welcome stamps land now.
  const confirmed = await confirmCardEmail(db, shop.id, cardId);
  // Also refresh when it was unconfirmed: the pass drops its "confirm to redeem" line.
  if (confirmed.granted > 0 || confirmed.rewardEarned || !card.emailConfirmedAt) scheduleWalletUpdate(shop, confirmed.card);
  track("card_email_confirmed", { welcome_granted: confirmed.granted }, { shopSlug: slug });
  redirect(`/${slug}/card/${cardId}${confirmed.granted > 0 ? "?welcome=1" : ""}`);
}

export type BackupState = { ok?: boolean; error?: string };

export async function backupCardEmail(slug: string, cardId: string, _prev: BackupState, formData: FormData): Promise<BackupState> {
  const parsed = z.string().email().safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
  if (!parsed.success) return { error: "Enter a valid email address." };
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await getCard(db, shop.id, cardId);
  if (!card || !(await holdsCard(shop.id, cardId))) return { error: "Card not found." };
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
    await sendCardLinkEmail(parsed.data, publicShop(shop), openLinkUrl(shop.slug, cardId, parsed.data));
  } catch (e) {
    console.error("[email] backup failed", e);
    return { error: emailFailMessage(e, "We saved your email but couldn't send the link. Try again in a minute.") };
  }
  track("card_email_backup", {}, { shopSlug: shop.slug });
  return { ok: true };
}

export type FinishState = {
  errors?: Partial<Record<"firstName" | "email" | "birthday", string>>;
  error?: string;
  /** Masked address the confirm link went to. */
  sentTo?: string;
  /** The email already had a card here; its link went there instead. */
  existing?: boolean;
};

const finishSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(40),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  birthMonth: z.coerce.number().int().min(1).max(12).optional(),
  birthDay: z.coerce.number().int().min(1).max(31).optional(),
});

/** "Finish your card" on a scan-to-Wallet card: save details, then email the link that confirms them. */
export async function finishCardDetails(slug: string, cardId: string, _prev: FinishState, formData: FormData): Promise<FinishState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  if (!(await holdsCard(shop.id, cardId))) return { error: "Open this card on the phone that has it." };
  // This page may predate a merge (a second card on the same phone, folded in when it hit Wallet): save
  // the details on the card the stamps went to, and hand this browser that card.
  const target = await resolveCard(db, shop.id, cardId);
  if (!target) return { error: "Card not found." };
  if (target.id !== cardId) {
    await setCardCookie(shop.id, target.id);
    if (target.email) return { error: "Your card is already saved to an email. Refresh this page to see it." };
    cardId = target.id;
  }
  const blank = (k: string) => { const v = String(formData.get(k) ?? ""); return v === "" ? undefined : v; };
  const parsed = finishSchema.safeParse({ firstName: formData.get("firstName") ?? "", email: formData.get("email") ?? "", birthMonth: blank("birthMonth"), birthDay: blank("birthDay") });
  if (!parsed.success) {
    const errors: FinishState["errors"] = {};
    for (const i of parsed.error.issues) {
      const k = i.path[0] === "birthMonth" || i.path[0] === "birthDay" ? "birthday" : (i.path[0] as "firstName" | "email");
      errors[k] ??= k === "birthday" ? "Pick a real date." : i.message;
    }
    return { errors };
  }
  const f = parsed.data;
  if ((f.birthMonth === undefined) !== (f.birthDay === undefined)) return { errors: { birthday: "Pick both month and day, or neither." } };
  const rl = await checkRateLimit(db, `backup:${cardId}`, 3, 60 * 60_000);
  if (!rl.allowed) return { error: "We've sent a few emails already. Check your inbox, or try again in an hour." };

  const r = await finishCard(db, shop.id, cardId, {
    firstName: f.firstName,
    email: f.email,
    birthMonth: f.birthMonth ?? null,
    birthDay: f.birthDay ?? null,
    marketingOptIn: formData.get("marketing") === "on",
    marketingWording: consentWording("marketing", shop.name),
  });
  try {
    if (r.status === "email_taken") {
      // Never attach someone else's address: their card's link goes to their inbox instead.
      await sendCardLinkEmail(f.email, publicShop(shop), openLinkUrl(slug, r.other.id, f.email));
      track("card_finish_existing", {}, { shopSlug: slug });
      return { sentTo: maskEmail(f.email), existing: true };
    }
    await sendCardLinkEmail(f.email, publicShop(shop), openLinkUrl(slug, cardId, f.email), { welcomeStamps: r.card.pendingWelcomeStamps });
  } catch (e) {
    console.error("[email] finish-card link failed", e);
    return { error: emailFailMessage(e, "We saved your details but couldn't send the email. Try again in a minute.") };
  }
  track("card_details_added", { marketing_opt_in: formData.get("marketing") === "on" }, { shopSlug: slug });
  return { sentTo: maskEmail(f.email) };
}

export type OffersState = { error?: string };

/** The "offers on this card" switch. Off until the customer turns it on; every change is logged. */
export async function setCardOffers(slug: string, cardId: string, on: boolean): Promise<OffersState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  if (!(await holdsCard(shop.id, cardId))) return { error: "Open this card on the phone that has it." };
  const target = await resolveCard(db, shop.id, cardId);
  if (!target) return { error: "Card not found." };
  const rl = await checkRateLimit(db, `offers:${target.id}`, 20, 60 * 60_000);
  // Turning them off always works, however often they've changed their mind.
  if (on && !rl.allowed) return { error: "Too many changes. Try again in an hour." };
  const card = await setOffersOptIn(db, shop.id, target.id, on, consentWording("wallet_offers", shop.name));
  if (card) scheduleWalletUpdate(shop, card);
  track(on ? "offers_on" : "offers_off", {}, { shopSlug: slug });
  revalidatePath(`/${slug}/card/${cardId}`);
  return {};
}

export type CardStatus = { movedTo?: string; inWallet: boolean };

/** Polled by the card page after the Wallet sheet closes: was this card merged, or did it reach Wallet? */
export async function cardStatus(slug: string, cardId: string): Promise<CardStatus> {
  const shop = await getShopBySlug(db, slug);
  if (!shop || !(await holdsCard(shop.id, cardId))) return { inWallet: false };
  const card = await getCard(db, shop.id, cardId);
  if (card?.mergedIntoId) return { movedTo: `/${slug}/card/${cardId}/follow`, inWallet: true };
  const reg = await db.select({ id: walletRegistrations.cardId }).from(walletRegistrations).where(eq(walletRegistrations.cardId, cardId)).limit(1);
  if (reg.length > 0) return { inWallet: true };
  const saved = card ? await googlePassSaved(shop, card).catch((e) => { console.error("[google] saved check failed", e); return false; }) : false;
  return { inWallet: saved };
}

export type DemoState = { stamps?: number; reward?: string | null; error?: string };

/**
 * The landing-page demo café only: the visitor plays barista on their own card, so they can watch the
 * stamp (and later the reward) land on their lock screen. Refused for every real shop.
 */
export async function demoStamp(slug: string, cardId: string): Promise<DemoState> {
  if (!DEMO_SHOP_SLUG || slug !== DEMO_SHOP_SLUG) return { error: "Not available here." };
  const shop = await getShopBySlug(db, slug);
  if (!shop || !(await holdsCard(shop.id, cardId))) return { error: "Open this card on the phone that has it." };
  const rl = await checkRateLimit(db, `demo:${await clientIp()}`, 60, 60 * 60_000);
  if (!rl.allowed) return { error: "That's a lot of coffee. Try again in a bit." };
  const r = await stampCard(db, shop.id, cardId, { source: "barista_scan", actor: "Demo" });
  if (r.duplicate) return { error: "One stamp at a time. Give it a few seconds." };
  scheduleWalletUpdate(shop, r.card);
  return { stamps: r.card.stamps, reward: r.rewardsEarned?.[0] ?? null };
}

/** Demo café only: empty the card so the visitor can run the story again. */
export async function demoReset(slug: string, cardId: string): Promise<DemoState> {
  if (!DEMO_SHOP_SLUG || slug !== DEMO_SHOP_SLUG) return { error: "Not available here." };
  const shop = await getShopBySlug(db, slug);
  if (!shop || !(await holdsCard(shop.id, cardId))) return { error: "Open this card on the phone that has it." };
  const r = await resetCard(db, shop.id, cardId, { source: "system", actor: "Demo" });
  scheduleWalletUpdate(shop, r.card);
  return { stamps: 0, reward: null };
}

export type PhoneState = {
  /** A code is on its way to `display`. */
  step?: "code";
  /** E.164, echoed back so the code form can send it with the code (card page only, never to a stranger). */
  phone?: string;
  /** How to show the number: in full to the card's holder, masked on the locked page. */
  display?: string;
  error?: string;
  /** Texts aren't really sent (no Twilio yet): the code is in the server log. */
  testMode?: boolean;
};

/** Texting costs money and attracts fraud, so every send is capped per card, network, number and shop. */
async function smsSendAllowed(shopId: string, cardId: string, phone: string): Promise<string | null> {
  const ip = await clientIp();
  const checks: [string, number, number][] = [
    [`sms_send:card:${cardId}`, 5, 60 * 60_000],
    [`sms_send:ip:${ip}`, 10, 60 * 60_000],
    [`sms_send:phone:${phone}`, 5, 24 * 60 * 60_000],
    [`sms_send:shop:${shopId}`, 300, 24 * 60 * 60_000],
  ];
  for (const [key, limit, windowMs] of checks) {
    if (!(await checkRateLimit(db, key, limit, windowMs)).allowed) return "We've sent a few codes already. Try again in a bit.";
  }
  return null;
}

async function textCode(phone: string): Promise<string | null> {
  try {
    await sendCode(phone);
    return null;
  } catch (e) {
    if (e instanceof SmsRefused) return e.message;
    if (e instanceof SmsNotConfigured) return "Texting isn't switched on yet. Add your email instead.";
    console.error("[sms] send failed", e);
    return "Couldn't send the text. Try again in a minute.";
  }
}

async function codeMatches(phone: string, code: string): Promise<{ ok: boolean; error?: string }> {
  try {
    return { ok: await checkCode(phone, code) };
  } catch (e) {
    if (e instanceof SmsRefused) return { ok: false, error: e.message };
    console.error("[sms] check failed", e);
    return { ok: false, error: "Couldn't check the code. Try again in a minute." };
  }
}

/** The first name from the sign-up box, trimmed; null if blank. */
function cleanFirstName(v: FormDataEntryValue | null): string | null {
  return String(v ?? "").trim().slice(0, 40) || null;
}

const NAME_NEEDED = "Enter your first name.";

/** The card this browser holds, following a merge (the page may predate one). Null if it holds none. */
async function heldCard(shopId: string, cardId: string) {
  if (!(await holdsCard(shopId, cardId))) return null;
  const target = await resolveCard(db, shopId, cardId);
  if (target && target.id !== cardId) await setCardCookie(shopId, target.id);
  return target;
}

/** Card page: text a code to the number they typed. */
export async function sendPhoneCode(slug: string, cardId: string, _prev: PhoneState, formData: FormData): Promise<PhoneState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await heldCard(shop.id, cardId);
  if (!card) return { error: "Open this card on the phone that has it." };
  // A name goes with the number, so staff can greet and find the person at the counter.
  if (!cleanFirstName(formData.get("firstName")) && !card.firstName) return { error: NAME_NEEDED };
  const phone = parsePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "Enter a Canadian or US mobile number, like (613) 555-0142." };
  const limited = await smsSendAllowed(shop.id, card.id, phone);
  if (limited) return { error: limited };
  const failed = await textCode(phone);
  if (failed) return { error: failed };
  track("card_phone_code_sent", {}, { shopSlug: slug });
  return { step: "code", phone, display: formatPhone(phone), testMode: smsTestMode() };
}

/** Card page: check the texted code, save the number and hand over the stamps held for it. */
export async function confirmPhoneCode(slug: string, cardId: string, _prev: PhoneState, formData: FormData): Promise<PhoneState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await heldCard(shop.id, cardId);
  if (!card) return { error: "Open this card on the phone that has it." };
  const phone = parsePhone(String(formData.get("phone") ?? ""));
  if (!phone) return { error: "Enter your number again." };
  const again = { step: "code" as const, phone, display: formatPhone(phone) };
  const name = card.firstName ? null : cleanFirstName(formData.get("firstName"));
  if (!card.firstName && !name) return { ...again, error: NAME_NEEDED };
  const code = parseCode(String(formData.get("code") ?? ""));
  if (!code) return { ...again, error: "Enter the 6-digit code from the text." };
  if (!(await checkRateLimit(db, `sms_check:${card.id}`, 10, 60 * 60_000)).allowed) return { ...again, error: "Too many tries. Ask for a new code in a bit." };
  const m = await codeMatches(phone, code);
  if (!m.ok) return { ...again, error: m.error ?? "That code isn't right. Check the text and try again." };

  if (name) await setCardFirstName(db, shop.id, card.id, name);
  const r = await confirmCardPhone(db, shop.id, card.id, phone);
  if (r.status === "phone_taken") {
    // They proved the number, so the card it's on is theirs. A fresh guest card folds into it.
    if (!isGuestCard(card)) return { ...again, error: "That number is already on another card here. Ask at the counter if it's yours." };
    const folded = await foldGuestInto(db, shop.id, card.id, r.other.id);
    if (folded) {
      scheduleWalletUpdate(shop, folded.keeper);
      scheduleWalletUpdate(shop, folded.gone);
    }
    await setCardCookie(shop.id, r.other.id);
    track("card_phone_existing", {}, { shopSlug: slug });
    redirect(`/${slug}/card/${r.other.id}?welcome=back`);
  }
  scheduleWalletUpdate(shop, r.card);
  track("card_phone_confirmed", { welcome_granted: r.granted }, { shopSlug: slug });
  redirect(`/${slug}/card/${r.card.id}?welcome=${r.granted > 0 ? "phone" : "phone0"}`);
}

/** Locked card page: text a code to the card's own number (shown masked). */
export async function sendOpenCode(slug: string, cardId: string): Promise<PhoneState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await getCard(db, shop.id, cardId);
  if (!card?.phone) return { error: "This card has no number saved." };
  const limited = await smsSendAllowed(shop.id, card.id, card.phone);
  if (limited) return { error: limited };
  const failed = await textCode(card.phone);
  if (failed) return { error: failed };
  track("card_open_code_sent", {}, { shopSlug: slug });
  return { step: "code", display: maskPhone(card.phone), testMode: smsTestMode() };
}

/** Locked card page: the right code moves the card to this phone, like the emailed link does. */
export async function openWithCode(slug: string, cardId: string, prev: PhoneState, formData: FormData): Promise<PhoneState> {
  const shop = await getShopBySlug(db, slug);
  if (!shop) return { error: "Shop not found." };
  const card = await getCard(db, shop.id, cardId);
  if (!card?.phone) return { error: "This card has no number saved." };
  const again = { step: "code" as const, display: prev.display ?? maskPhone(card.phone) };
  const code = parseCode(String(formData.get("code") ?? ""));
  if (!code) return { ...again, error: "Enter the 6-digit code from the text." };
  if (!(await checkRateLimit(db, `sms_check:${card.id}`, 10, 60 * 60_000)).allowed) return { ...again, error: "Too many tries. Ask for a new code in a bit." };
  const m = await codeMatches(card.phone, code);
  if (!m.ok) return { ...again, error: m.error ?? "That code isn't right. Check the text and try again." };
  await setCardCookie(shop.id, card.id);
  track("card_opened_by_code", {}, { shopSlug: slug });
  redirect(`/${slug}/card/${card.id}`);
}
