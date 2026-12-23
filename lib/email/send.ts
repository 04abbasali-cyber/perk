import { Resend } from "resend";
import nodemailer from "nodemailer";
import { getEnv } from "@/lib/env";
import { FEEDBACK_EMAIL } from "@/lib/feedback";
import { buildCardLinkEmail, buildMagicLinkEmail, type EmailContent } from "@/lib/email/templates";
import type { PublicShop } from "@/lib/db/queries/shops";

type Sender = "resend" | "smtp" | null;

/** Replies go to the contact address, unless it's still the placeholder (then to the sending account). */
const replyTo = FEEDBACK_EMAIL.endsWith("@example.com") ? undefined : FEEDBACK_EMAIL;

/** Which service sends email: Resend (needs a domain) first, else a mail account over SMTP (e.g. Gmail). */
export function emailSender(env = getEnv()): Sender {
  if (env.AUTH_RESEND_KEY) return "resend";
  if (env.SMTP_USER && env.SMTP_PASSWORD) return "smtp";
  return null;
}

/** False on a live site with no way to send: emails would go nowhere. */
export function isEmailConfigured(): boolean {
  return emailSender() !== null || process.env.NODE_ENV !== "production";
}

/**
 * Gmail only sends as the signed-in account, so keep the display name from AUTH_EMAIL_FROM
 * ("Punchline <…>") and use the account's own address.
 */
export function smtpFrom(emailFrom: string, user: string): string {
  const name = /^\s*"?([^"<]*?)"?\s*</.exec(emailFrom)?.[1]?.trim() || "Punchline";
  return `${name} <${user}>`;
}

let transport: nodemailer.Transporter | null = null;
function smtp(env = getEnv()): nodemailer.Transporter {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
  return transport;
}

export class EmailNotConfigured extends Error {
  constructor() {
    super("Email isn't switched on yet.");
  }
}

/**
 * Send through Resend. Without a key: development logs the link to the console. A live site logs
 * owner sign-in links (so the operator can still get in from the server logs) but refuses customer
 * emails, so no screen claims an email was sent when it wasn't.
 */
async function deliver(to: string, content: EmailContent, devLabel: string, devUrl: string, opts: { operatorOnly?: boolean } = {}): Promise<void> {
  const env = getEnv();
  const sender = emailSender(env);
  if (sender === "smtp") {
    try {
      await smtp(env).sendMail({ from: smtpFrom(env.AUTH_EMAIL_FROM, env.SMTP_USER!), to, replyTo, subject: content.subject, html: content.html, text: content.text });
    } catch (e) {
      throw new Error(`Email failed: ${(e as Error).message}`);
    }
    return;
  }
  if (!sender) {
    if (!isEmailConfigured() && !opts.operatorOnly) throw new EmailNotConfigured();
    console.log(`\n[perk] ${devLabel} for ${to}:\n${devUrl}\n`);
    return;
  }
  const resend = new Resend(env.AUTH_RESEND_KEY);
  const { error } = await resend.emails.send({ from: env.AUTH_EMAIL_FROM, to, replyTo, ...content });
  if (error) throw new Error(`Email failed: ${error.message}`);
}

/** Owner sign-in (magic link) email. */
export async function sendMagicLinkEmail(to: string, url: string): Promise<void> {
  const { host } = new URL(url);
  await deliver(to, buildMagicLinkEmail({ url, host, replyTo: FEEDBACK_EMAIL }), "Magic link", url, { operatorOnly: true });
}

/** Email a customer the link to their web card. */
export async function sendCardLinkEmail(to: string, shop: PublicShop, url: string, opts: { welcomeStamps?: number } = {}): Promise<void> {
  await deliver(to, buildCardLinkEmail({ shop, url, welcomeStamps: opts.welcomeStamps }), "Card link email", url);
}

/** Billing reminder to a café owner. Without an email service, development logs it instead. */
export async function sendOwnerEmail(to: string, content: EmailContent, url: string): Promise<void> {
  await deliver(to, content, `Billing email "${content.subject}"`, url, { operatorOnly: true });
}
