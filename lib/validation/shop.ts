import { z } from "zod";
import { isValidSlug } from "@/lib/slug";
import { CARD_PATTERNS, PHOTO_MOODS, STAMP_LOOKS, STAMP_STYLES } from "@/lib/db/schema";
import { parseCoordinates } from "@/lib/wallet/nearby";

export const MAX_BONUS_TIERS = 3;

const rewardLabel = z.string().trim().min(2, "Describe the reward").max(80, "Keep it under 80 characters");

/** Stamp ink from a form: blank means auto (null). */
const stampColorField = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim().toLowerCase() : null))
  .refine((v) => v === null || /^#[0-9a-f]{6}$/.test(v), "Pick a stamp colour");

/**
 * An uploaded image's URL from a form. Missing leaves it as it is; blank removes it. The server
 * actions also check it points at our own storage (lib/storage/logos.ts checkImageUrls).
 */
const imageUrlField = z
  .string()
  .optional()
  .transform((v) => (v === undefined ? undefined : v.trim() || null))
  .refine((v) => v == null || (v.length <= 500 && /^https?:\/\//.test(v)), "That image link isn't valid");

const IMAGE_FIELDS = {
  logoUrl: imageUrlField,
  coverUrl: imageUrlField,
  stampImageUrl: imageUrlField,
  photoMood: z.enum(PHOTO_MOODS).default("natural"),
};

const bonusTier = z.object({ stamps: z.coerce.number().int().min(1), reward: rewardLabel });

/** Bonus tiers arrive as a JSON string from the settings form; missing/blank means none. */
const rewardTiersField = z
  .string()
  .optional()
  .transform((raw, ctx) => {
    if (!raw || !raw.trim()) return [] as { stamps: number; reward: string }[];
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { ctx.addIssue({ code: "custom", message: "Bonus rewards are malformed" }); return z.NEVER; }
    const r = z.array(bonusTier).max(MAX_BONUS_TIERS, `At most ${MAX_BONUS_TIERS} bonus rewards`).safeParse(parsed);
    if (!r.success) { ctx.addIssue({ code: "custom", message: r.error.issues[0]?.message ?? "Check the bonus rewards" }); return z.NEVER; }
    return r.data;
  });

export const shopSettingsSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(60, "Name is too long"),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
    stampsRequired: z.coerce.number().int().min(3, "At least 3 stamps").max(30, "At most 30 stamps"),
    rewardText: rewardLabel,
    rewardTiers: rewardTiersField,
    stampStyle: z.enum(STAMP_STYLES).default("check"),
    pattern: z.enum(CARD_PATTERNS).default("none"),
    stampLook: z.enum(STAMP_LOOKS).default("classic"),
    stampColor: stampColorField,
    ...IMAGE_FIELDS,
    stampMode: z.enum(["barista", "customer"]),
    customerScanCooldownMin: z.coerce.number().int().min(1).max(1440),
    counterQr: z.enum(["printed", "screen"]).default("printed"),
    welcomeStamps: z.coerce.number().int().min(0).max(5).optional(),
    nearbyAlerts: z.string().optional().transform((v) => v === "on"),
    coordinates: z.string().trim().max(60).optional().default(""),
    nearbyText: z.string().trim().max(80, "Keep it under 80 characters").optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.coordinates && !parseCoordinates(v.coordinates)) ctx.addIssue({ code: "custom", path: ["coordinates"], message: "Paste them like 43.6532, -79.3832" });
    if (v.welcomeStamps !== undefined && v.welcomeStamps >= v.stampsRequired) ctx.addIssue({ code: "custom", path: ["welcomeStamps"], message: "The head start has to be smaller than the card" });
    if (v.nearbyAlerts && !v.coordinates) ctx.addIssue({ code: "custom", path: ["coordinates"], message: "Add your shop's location to turn this on" });
    const seen = new Set<number>();
    for (const t of v.rewardTiers) {
      if (t.stamps >= v.stampsRequired) ctx.addIssue({ code: "custom", path: ["rewardTiers"], message: `Bonus rewards must need fewer than ${v.stampsRequired} stamps` });
      if (seen.has(t.stamps)) ctx.addIssue({ code: "custom", path: ["rewardTiers"], message: "Two bonus rewards can't need the same number of stamps" });
      seen.add(t.stamps);
    }
  })
  .transform(({ coordinates, nearbyText, ...v }) => {
    const at = parseCoordinates(coordinates);
    return {
      ...v,
      rewardTiers: [...v.rewardTiers].sort((a, b) => a.stamps - b.stamps),
      latitude: at?.latitude ?? null,
      longitude: at?.longitude ?? null,
      nearbyText: nearbyText || null,
    };
  });

export const onboardingSchema = z
  .object({
    name: z.string().trim().min(2, "Name is too short").max(60, "Name is too long"),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
    stampsRequired: z.coerce.number().int().min(3, "At least 3 stamps").max(30, "At most 30 stamps"),
    rewardText: rewardLabel,
    stampStyle: z.enum(STAMP_STYLES).default("cup"),
    pattern: z.enum(CARD_PATTERNS).default("none"),
    stampLook: z.enum(STAMP_LOOKS).default("classic"),
    stampColor: stampColorField,
    ...IMAGE_FIELDS,
    welcomeStamps: z.coerce.number().int().min(0).max(5).default(2),
    stampMode: z.enum(["barista", "customer"]),
    customerScanCooldownMin: z.coerce.number().int().min(1).max(1440).default(15),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .refine(isValidSlug, "Use 3–40 lowercase letters, numbers or dashes (some words are reserved)"),
  })
  .refine((v) => v.welcomeStamps < v.stampsRequired, { path: ["welcomeStamps"], message: "The head start has to be smaller than the card" });

export type ShopSettingsInput = z.infer<typeof shopSettingsSchema>;
export type OnboardingInput = z.infer<typeof onboardingSchema>;

export type FieldErrors = Record<string, string>;

export function fieldErrors(err: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

export function formToObject(formData: FormData, keys: string[]): Record<string, string> {
  const o: Record<string, string> = {};
  for (const k of keys) {
    const v = formData.get(k);
    if (typeof v === "string") o[k] = v;
  }
  return o;
}

export const ONBOARDING_KEYS = ["name", "brandColor", "stampsRequired", "rewardText", "stampMode", "customerScanCooldownMin"];
const LOOK_KEYS = ["stampStyle", "pattern", "stampLook", "stampColor", "logoUrl", "coverUrl", "stampImageUrl", "photoMood"];
export const SETTINGS_KEYS = [...ONBOARDING_KEYS, ...LOOK_KEYS, "rewardTiers", "welcomeStamps", "counterQr", "nearbyAlerts", "coordinates", "nearbyText"];
/** Fields the /start flow and onboarding post. */
export const SETUP_KEYS = [...ONBOARDING_KEYS, ...LOOK_KEYS, "welcomeStamps", "slug"];
