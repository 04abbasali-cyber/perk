import {
  pgTable, text, uuid, integer, timestamp, bigserial, primaryKey, uniqueIndex, index, jsonb, boolean, doublePrecision,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AdapterAccountType } from "next-auth/adapters";

export const STAMP_MODES = ["barista", "customer"] as const;
/** Self-stamp QR: a printed poster (fixed code) or a counter screen whose code changes every 30 seconds. */
export const COUNTER_QR_MODES = ["printed", "screen"] as const;

/** Visual template for the stamp cells (web card, staff scanner, Apple Wallet strip). */
export const STAMP_STYLES = ["check", "star", "heart", "cup", "bean", "croissant", "donut", "cookie", "cake", "icecream", "leaf", "sparkle", "flower", "sun", "moon", "paw", "smile"] as const;
export type StampStyle = (typeof STAMP_STYLES)[number];

/**
 * A bonus reward banked part-way along the card, e.g. { stamps: 5, reward: "Free coffee" }
 * on a 10-stamp card whose final reward (stamps_required / reward_text) is a gelato.
 */
export type RewardTier = { stamps: number; reward: string };

/** Background art behind the stamps. Drawn tone-on-tone in the card colour. */
export const CARD_PATTERNS = ["none", "dots", "stripes", "gingham", "waves", "terrazzo", "beans", "confetti", "sunburst", "scallops", "checker"] as const;
export type CardPattern = (typeof CARD_PATTERNS)[number];

/** How the stamps sit on the card: on a paper ticket, as rubber-stamp ink, straight on the art, or punched through the paper. */
export const STAMP_LOOKS = ["classic", "inked", "punched", "floating"] as const;
export type StampLook = (typeof STAMP_LOOKS)[number];

/** How a card photo is treated: as shot, washed in the card colour, or darkened so stamps pop. */
export const PHOTO_MOODS = ["natural", "tinted", "moody"] as const;
export type PhotoMood = (typeof PHOTO_MOODS)[number];

export const shops = pgTable("shops", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  logoUrl: text("logo_url"),
  brandColor: text("brand_color").notNull().default("#1f1f1f"),
  stampsRequired: integer("stamps_required").notNull().default(10),
  rewardText: text("reward_text").notNull().default("Free coffee"),
  rewardTiers: jsonb("reward_tiers").$type<RewardTier[]>().notNull().default([]),
  stampStyle: text("stamp_style", { enum: STAMP_STYLES }).notNull().default("check"),
  pattern: text("pattern", { enum: CARD_PATTERNS }).notNull().default("none"),
  stampLook: text("stamp_look", { enum: STAMP_LOOKS }).notNull().default("classic"),
  /** Stamp ink. Null picks one that reads on the card. */
  stampColor: text("stamp_color"),
  /** Optional photo behind the stamps (wallet strip / Google hero). Replaces the pattern. */
  coverUrl: text("cover_url"),
  photoMood: text("photo_mood", { enum: PHOTO_MOODS }).notNull().default("natural"),
  /** Optional image used as the stamp (a logo or anything round-ish). Overrides stampStyle. */
  stampImageUrl: text("stamp_image_url"),
  /** Unused since customers can no longer stamp their own card: this, the cooldown, counter_qr and qr_secret. */
  stampMode: text("stamp_mode", { enum: STAMP_MODES }).notNull().default("barista"),
  customerScanCooldownMin: integer("customer_scan_cooldown_min").notNull().default(15),
  counterQr: text("counter_qr", { enum: COUNTER_QR_MODES }).notNull().default("printed"),
  /** Stamps a brand-new card starts with (head start makes people far likelier to finish). */
  welcomeStamps: integer("welcome_stamps").notNull().default(2),
  programType: text("program_type", { enum: ["stamps"] }).notNull().default("stamps"),
  staffPin: text("staff_pin").notNull(),
  staffPinVersion: integer("staff_pin_version").notNull().default(1),
  qrSecret: text("qr_secret").notNull(),
  googleClassId: text("google_class_id"),
  /**
   * Nearby reminder, off unless the owner turns it on. With coordinates set, Apple passes carry a
   * location (a quiet lock-screen suggestion near the shop) and the Google class a merchant location
   * (a notification, if the customer allows nearby passes). Wallets pick the radius, not us.
   */
  nearbyAlerts: boolean("nearby_alerts").notNull().default(false),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  /** Optional lock-screen line for Apple. Blank means a default built from the card. */
  nearbyText: text("nearby_text"),
  /** End of the free pilot. No card is asked for at sign-up; the café adds one in the dashboard before this. */
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }).notNull().default(sql`now() + interval '30 days'`),
  /** Never billed or paused (demo and test cafés, friends). Shops that existed before billing start exempt. */
  billingExempt: boolean("billing_exempt").notNull().default(false),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  /** Stripe's subscription status as last seen (trialing, active, past_due, canceled, unpaid, ...). */
  subscriptionStatus: text("subscription_status"),
  subscriptionPeriodEnd: timestamp("subscription_period_end", { withTimezone: true }),
  subscriptionCancelAtPeriodEnd: boolean("subscription_cancel_at_period_end").notNull().default(false),
  /** When a renewal first failed; the grace period counts from here. Cleared once a payment goes through. */
  pastDueSince: timestamp("past_due_since", { withTimezone: true }),
  /** Which billing reminder emails have gone out (see lib/billing/reminders.ts). */
  billingEmailStage: integer("billing_email_stage").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What a café designs on /start before it has an account. The draft waits here, keyed by the email
 *  the magic link went to, so signing in on another device still finds it. Deleted once the shop exists. */
export type ShopDraftData = {
  name: string;
  brandColor: string;
  stampStyle: StampStyle;
  /** Added later; older drafts don't have them. */
  pattern?: CardPattern;
  stampLook?: StampLook;
  stampColor?: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
  photoMood?: PhotoMood;
  stampImageUrl?: string | null;
  stampsRequired: number;
  rewardText: string;
  welcomeStamps: number;
  slug: string;
};

export const shopDrafts = pgTable("shop_drafts", {
  email: text("email").primaryKey(),
  data: jsonb("data").$type<ShopDraftData>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const owners = pgTable("owners", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const shopOwners = pgTable(
  "shop_owners",
  {
    shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id").notNull().references(() => owners.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.shopId, t.ownerId] })],
);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    shortCode: text("short_code").notNull(),
    stamps: integer("stamps").notNull().default(0),
    /** Banked, unredeemed reward labels in the order they were earned. */
    /** @deprecated Legacy counter kept by 0001 for rolling deploys; read pendingRewards instead. */
    rewardsAvailable: integer("rewards_available").notNull().default(0),
    pendingRewards: jsonb("pending_rewards").$type<string[]>().notNull().default([]),
    email: text("email"),
    firstName: text("first_name"),
    /** Optional birthday, month and day only (no year). */
    birthMonth: integer("birth_month"),
    birthDay: integer("birth_day"),
    appleAuthToken: text("apple_auth_token").notNull(),
    googleObjectId: text("google_object_id"),
    /** Welcome stamps held back on a scan-to-Wallet card until its owner confirms an email. */
    pendingWelcomeStamps: integer("pending_welcome_stamps").notNull().default(0),
    /** When the owner tapped the emailed link, proving the address is theirs. */
    emailConfirmedAt: timestamp("email_confirmed_at", { withTimezone: true }),
    /** Mobile number in E.164 (+1XXXXXXXXXX). Saved only once a texted code proves it, so set means confirmed. */
    phone: text("phone"),
    phoneConfirmedAt: timestamp("phone_confirmed_at", { withTimezone: true }),
    /** Welcome stamps held back until the owner confirms a phone number (the rest wait on the email). */
    pendingPhoneStamps: integer("pending_phone_stamps").notNull().default(0),
    /** When the "free stamps waiting" lock-screen nudge went out, right after the pass first landed in Wallet. */
    welcomeNudgedAt: timestamp("welcome_nudged_at", { withTimezone: true }),
    /** Set when this guest card was folded into another card on the same phone; its pass shows as voided. */
    mergedIntoId: uuid("merged_into_id"),
    /** The customer turned on "offers on my card". Off unless they do; every change is logged in consents. */
    offersOptIn: boolean("offers_opt_in").notNull().default(false),
    lastStampedAt: timestamp("last_stamped_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("cards_shop_short_code").on(t.shopId, t.shortCode),
    /** One card per email per shop (emails are stored lowercased; NULLs don't collide). */
    uniqueIndex("cards_shop_email").on(t.shopId, t.email),
    /** One card per phone number per shop. */
    uniqueIndex("cards_shop_phone").on(t.shopId, t.phone),
    index("cards_shop_last_stamped").on(t.shopId, t.lastStampedAt),
  ],
);

export const EVENT_TYPES = ["card_created", "stamp", "reward_earned", "redeem", "adjust"] as const;
export type EventType = (typeof EVENT_TYPES)[number];
/** customer_scan: only on old history. Customers can't stamp their own card any more. */
export const EVENT_SOURCES = ["barista_scan", "customer_scan", "owner_adjust", "system"] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

export const events = pgTable(
  "events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
    type: text("type", { enum: EVENT_TYPES }).notNull(),
    delta: integer("delta").notNull().default(0),
    source: text("source", { enum: EVENT_SOURCES }).notNull(),
    actor: text("actor"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("events_shop_created").on(t.shopId, t.createdAt),
    index("events_card_created").on(t.cardId, t.createdAt),
  ],
);

/** marketing: offers by email. wallet_offers: offers on the stamp card itself. */
export const CONSENT_KINDS = ["terms", "marketing", "wallet_offers"] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

/**
 * Append-only consent log. Every sign-up writes one row per checkbox with the exact wording shown,
 * whether it was ticked, and when. The latest row per (card, kind) is the current state.
 */
export const consents = pgTable(
  "consents",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: CONSENT_KINDS }).notNull(),
    granted: boolean("granted").notNull(),
    wording: text("wording").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("consents_card_kind_created").on(t.cardId, t.kind, t.createdAt)],
);

/** double: two stamps a visit. extra: something free, once per customer. message: just words. */
export const OFFER_KINDS = ["double", "extra", "message"] as const;
export type OfferKind = (typeof OFFER_KINDS)[number];

/** An offer a café put on the cards of customers who turned offers on. One runs at a time. */
export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    shopId: uuid("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: OFFER_KINDS }).notNull(),
    /** What the customer reads. Fixed wording for "double". */
    text: text("text").notNull(),
    /** Last day it runs, as the owner picked it (YYYY-MM-DD), and the moment that day ends for them. */
    endsOn: text("ends_on").notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** Set when the owner stops it early, or once the daily job has cleared it off the passes. */
    endedAt: timestamp("ended_at", { withTimezone: true }),
    /** How many customers it was sent to. */
    recipients: integer("recipients").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("offers_shop_created").on(t.shopId, t.createdAt)],
);

/** Who used an offer. The key is what makes a free extra once per customer. */
export const offerUses = pgTable(
  "offer_uses",
  {
    offerId: uuid("offer_id").notNull().references(() => offers.id, { onDelete: "cascade" }),
    cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.offerId, t.cardId] })],
);

export const walletRegistrations = pgTable(
  "wallet_registrations",
  {
    deviceLibraryId: text("device_library_id").notNull(),
    cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
    pushToken: text("push_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.deviceLibraryId, t.cardId] })],
);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

// ---- Auth.js tables (shape required by @auth/drizzle-adapter) ----
export const users = pgTable("users", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (a) => [primaryKey({ columns: [a.provider, a.providerAccountId] })],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

export type Shop = typeof shops.$inferSelect;
export type NewShop = typeof shops.$inferInsert;
export type Card = typeof cards.$inferSelect;
export type NewCard = typeof cards.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type Consent = typeof consents.$inferSelect;
export type Offer = typeof offers.$inferSelect;
export type NewConsent = typeof consents.$inferInsert;
export type Owner = typeof owners.$inferSelect;
export type WalletRegistration = typeof walletRegistrations.$inferSelect;
