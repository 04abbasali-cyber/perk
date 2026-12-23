import { randomBytes } from "node:crypto";
import { FEEDBACK_EMAIL } from "@/lib/feedback";
import { PRODUCT_NAME } from "@/lib/site";

export type EmailContent = { subject: string; text: string; html: string };

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Brand frame: 480px white card on Punchline paper, hairline border, green ink.
const WRAP_OPEN = `<div style="background:#f7f2e9;padding:24px 12px"><div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e3dacb;border-radius:14px;padding:24px;color:#18291f">`;
const WRAP_CLOSE = `</div></div>`;

function button(url: string, label: string, color: string): string {
  return `<p><a href="${escapeHtml(url)}" style="display:inline-block;background:${escapeHtml(color)};color:#fff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600">${label}</a></p>`;
}

const REPLY_TEXT = `Something not working, or an idea for ${PRODUCT_NAME}? Reply to this email and it reaches a person at ${FEEDBACK_EMAIL}.`;
const REPLY_HTML = `<p style="color:#737373;font-size:12px">Something not working, or an idea for ${PRODUCT_NAME}? Reply to this email and it reaches a person.</p>`;

/** A short random tag so every sign-in email gets its own subject; Gmail otherwise threads them under the oldest one. */
function subjectTag(): string {
  return randomBytes(3).readUIntBE(0, 3).toString(36).padStart(4, "0").slice(-4);
}

export function buildMagicLinkEmail(p: { url: string; host: string; replyTo: string }): EmailContent {
  const subject = `Your ${PRODUCT_NAME} sign-in link · ${subjectTag()}`;
  const spamText = `Can't find our emails? Check your spam or Promotions folder and mark this one "not spam".`;
  const text = `Sign in to ${PRODUCT_NAME} on ${p.host}:\n\n${p.url}\n\nThe link works once and expires in 24 hours. If you didn't request it you can ignore this email.\n\n${spamText}\n${REPLY_TEXT}`;
  const html = `${WRAP_OPEN}
<h1 style="font-family:Georgia,serif;font-weight:500;color:#1f4d3a;font-size:22px;margin:0 0 12px">Sign in to ${PRODUCT_NAME}</h1>
<p style="color:#525252">Tap the button to sign in on ${escapeHtml(p.host)}. The link works once and expires in 24 hours.</p>
${button(p.url, "Sign in", "#1f4d3a")}
<p style="color:#525252;font-size:14px">If you didn't request this you can ignore it.</p>
<p style="color:#737373;font-size:12px">${escapeHtml(spamText)}</p>
${REPLY_HTML}${WRAP_CLOSE}`;
  return { subject, text, html };
}

type CardShop = { name: string; brandColor: string; stampsRequired: number; rewardText: string };

export function buildCardLinkEmail(p: { shop: CardShop; url: string; welcomeStamps?: number }): EmailContent {
  const { shop, url } = p;
  const gift = p.welcomeStamps && p.welcomeStamps > 0 ? p.welcomeStamps : 0;
  if (gift) return buildConfirmEmail(shop, url, gift);
  const subject = `Your ${shop.name} stamp card`;
  const text = `Here's your ${shop.name} stamp card. Tap this link on the phone you want it on:\n\n${url}\n\nThe link works once, for 24 hours. You can ask for a new one from your card page.\n\nCollect ${shop.stampsRequired} stamps to earn: ${shop.rewardText}.\n\n${REPLY_TEXT}`;
  const html = `${WRAP_OPEN}
<h1 style="font-size:20px;margin:0 0 12px">Your ${escapeHtml(shop.name)} stamp card</h1>
<p style="color:#525252">Tap the button on the phone you want your card on. It moves your card, stamps and all, to that phone.</p>
${button(url, "Open my card", shop.brandColor)}
<p style="color:#737373;font-size:13px">The link works once, for 24 hours. You can ask for a new one from your card page.</p>
<p style="color:#525252;font-size:14px">Collect ${shop.stampsRequired} stamps to earn: ${escapeHtml(shop.rewardText)}.</p>
<p style="color:#737373;font-size:12px">Sent by ${PRODUCT_NAME} on behalf of ${escapeHtml(shop.name)}.</p>
${REPLY_HTML}${WRAP_CLOSE}`;
  return { subject, text, html };
}

/** Confirm-your-email for a scan-to-Wallet card: tapping it adds the held welcome stamps. */
function buildConfirmEmail(shop: CardShop, url: string, gift: number): EmailContent {
  const stamps = `${gift} free ${gift === 1 ? "stamp" : "stamps"}`;
  const subject = `Your ${stamps} at ${shop.name}`;
  const text = `Tap this link on the phone with your ${shop.name} card to confirm your email and collect your ${stamps}:\n\n${url}\n\nThe link works once, for 24 hours.\n\n${REPLY_TEXT}`;
  const html = `${WRAP_OPEN}
<h1 style="font-size:20px;margin:0 0 12px">Collect your ${escapeHtml(stamps)}</h1>
<p style="color:#525252">Tap the button on the phone with your ${escapeHtml(shop.name)} card. It confirms your email and adds the stamps to your card.</p>
${button(url, `Collect ${stamps}`, shop.brandColor)}
<p style="color:#737373;font-size:13px">The link works once, for 24 hours.</p>
<p style="color:#737373;font-size:12px">Sent by ${PRODUCT_NAME} on behalf of ${escapeHtml(shop.name)}.</p>
${REPLY_HTML}${WRAP_CLOSE}`;
  return { subject, text, html };
}

/** Billing reminders to café owners: trial ending, payment needed, paused. */
export function buildBillingEmail(p: { heading: string; body: string[]; url: string; cta: string }): EmailContent {
  const subject = p.heading;
  const text = `${p.heading}\n\n${p.body.join("\n\n")}\n\n${p.cta}: ${p.url}\n\n${REPLY_TEXT}`;
  const html = `${WRAP_OPEN}
<h1 style="font-family:Georgia,serif;font-weight:500;color:#1f4d3a;font-size:22px;margin:0 0 12px">${escapeHtml(p.heading)}</h1>
${p.body.map((b) => `<p style="color:#525252">${escapeHtml(b)}</p>`).join("\n")}
${button(p.url, escapeHtml(p.cta), "#1f4d3a")}
${REPLY_HTML}${WRAP_CLOSE}`;
  return { subject, text, html };
}
