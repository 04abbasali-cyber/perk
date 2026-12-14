import { z } from "zod";

export const JOIN_PLATFORMS = ["apple", "google", "web"] as const;
export type JoinPlatform = (typeof JOIN_PLATFORMS)[number];

export type JoinFields = {
  firstName: string;
  email: string;
  birthMonth: number | null;
  birthDay: number | null;
  marketingOptIn: boolean;
  platform: JoinPlatform;
};
export type JoinFieldErrors = Partial<Record<"firstName" | "email" | "birthday" | "terms", string>>;

/** Days in a month, allowing Feb 29 since we don't store a year. */
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

const optionalInt = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || Number.isInteger(v), "Not a number");

/** Parse the sign-up form. Returns field-level messages written for the customer. */
export function parseJoinForm(fd: FormData): { ok: true; data: JoinFields } | { ok: false; errors: JoinFieldErrors } {
  const errors: JoinFieldErrors = {};
  const firstName = String(fd.get("firstName") ?? "").trim().replace(/\s+/g, " ");
  if (!firstName) errors.firstName = "Enter your first name.";
  else if (firstName.length > 40) errors.firstName = "Keep it under 40 characters.";

  const emailRaw = String(fd.get("email") ?? "").trim().toLowerCase();
  const email = z.string().email().max(254).safeParse(emailRaw);
  if (!email.success) errors.email = "Enter a valid email address.";

  const month = optionalInt.safeParse(String(fd.get("birthMonth") ?? ""));
  const day = optionalInt.safeParse(String(fd.get("birthDay") ?? ""));
  let birthMonth: number | null = null;
  let birthDay: number | null = null;
  if (!month.success || !day.success) errors.birthday = "Pick a month and a day, or leave both empty.";
  else if ((month.data === null) !== (day.data === null)) errors.birthday = "Pick both a month and a day, or leave both empty.";
  else if (month.data !== null && day.data !== null) {
    if (month.data < 1 || month.data > 12 || day.data < 1 || day.data > DAYS_IN_MONTH[month.data - 1]) errors.birthday = "That date doesn't exist.";
    else [birthMonth, birthDay] = [month.data, day.data];
  }

  if (fd.get("terms") !== "on") errors.terms = "Tick the box to accept the card terms.";

  const platformRaw = String(fd.get("platform") ?? "web");
  const platform = (JOIN_PLATFORMS as readonly string[]).includes(platformRaw) ? (platformRaw as JoinPlatform) : "web";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { firstName, email: email.data!, birthMonth, birthDay, marketingOptIn: fd.get("marketing") === "on", platform } };
}

/** "a•••@example.com", so a confirmation never shows someone else's full address. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "•••";
  return `${user.slice(0, 1)}•••@${domain}`;
}
