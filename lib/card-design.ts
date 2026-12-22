import { z } from "zod";
import { CARD_PATTERNS, PHOTO_MOODS, STAMP_LOOKS, STAMP_STYLES, type CardPattern, type PhotoMood, type StampLook, type StampStyle } from "@/lib/db/schema";

/**
 * Everything that decides how a café's stamp card looks and works, in one shape. Shared by the
 * public designer (/start), onboarding and dashboard settings, so a card designed before sign-up
 * is exactly the card that goes live.
 */
export type CardDesign = {
  name: string;
  brandColor: string;
  stampStyle: StampStyle;
  pattern: CardPattern;
  stampLook: StampLook;
  /** Stamp ink; null means "pick one that reads". */
  stampColor: string | null;
  /** Uploaded images (public URLs). Null means none. */
  logoUrl: string | null;
  /** Photo behind the stamps; replaces the pattern. */
  coverUrl: string | null;
  photoMood: PhotoMood;
  /** An image used as the stamp; replaces the stamp icon. */
  stampImageUrl: string | null;
  stampsRequired: number;
  rewardText: string;
  welcomeStamps: number;
};

/** The uploaded-image parts of a design. Looks and presets leave them alone. */
export type DesignImages = Pick<CardDesign, "logoUrl" | "coverUrl" | "photoMood" | "stampImageUrl">;
export const NO_IMAGES: DesignImages = { logoUrl: null, coverUrl: null, photoMood: "natural", stampImageUrl: null };

/** The parts of a design that are purely visual: what a "look" sets. */
export type CardLook = Pick<CardDesign, "brandColor" | "stampStyle" | "pattern" | "stampLook" | "stampColor">;

export const DEFAULT_DESIGN: CardDesign = {
  name: "",
  brandColor: "#3e2a20",
  stampStyle: "cup",
  pattern: "beans",
  stampLook: "classic",
  stampColor: null,
  ...NO_IMAGES,
  stampsRequired: 10,
  rewardText: "Any drink, on us",
  welcomeStamps: 2,
};

/** Curated card colours: each holds white text at 4.5:1 or better. */
export const SWATCHES: { name: string; hex: string }[] = [
  { name: "Espresso", hex: "#3e2a20" },
  { name: "Moss", hex: "#3f5a2f" },
  { name: "Bottle", hex: "#1f4d3a" },
  { name: "Harbour", hex: "#24506b" },
  { name: "Night", hex: "#1d1e22" },
  { name: "Plum", hex: "#5b2a4a" },
  { name: "Berry", hex: "#a84b5c" },
  { name: "Terracotta", hex: "#a5462a" },
  { name: "Amber", hex: "#9a5b12" },
  { name: "Slate", hex: "#4a5560" },
];

/** Stamp inks offered next to "Auto". Brand honey and paper first; all hold up on dark cards. */
export const INKS: { name: string; hex: string }[] = [
  { name: "Honey", hex: "#d49a2a" },
  { name: "Paper", hex: "#f7f2e9" },
  { name: "Brick", hex: "#b5452c" },
  { name: "Rose", hex: "#e8a39a" },
  { name: "Sage", hex: "#a9c2a0" },
  { name: "Espresso", hex: "#2b1d16" },
];

export const PATTERN_LABELS: Record<CardPattern, string> = {
  none: "Plain", dots: "Polka", stripes: "Awning", gingham: "Gingham", waves: "Waves", terrazzo: "Terrazzo", beans: "Beans", confetti: "Confetti", sunburst: "Sunburst", scallops: "Scallops", checker: "Checker",
};

export const PHOTO_MOOD_LABELS: Record<PhotoMood, { name: string; hint: string }> = {
  natural: { name: "Natural", hint: "As you took it" },
  tinted: { name: "Tinted", hint: "Washed in your colour" },
  moody: { name: "Moody", hint: "Darker, stamps pop" },
};

export const STAMP_LOOK_LABELS: Record<StampLook, { name: string; hint: string }> = {
  classic: { name: "Classic", hint: "Enamel stamps on a ticket" },
  inked: { name: "Inked", hint: "Like a real rubber stamp" },
  punched: { name: "Punched", hint: "Holes through a paper card" },
  floating: { name: "Bold", hint: "Stamps right on your art" },
};

/**
 * Ready-made looks: one tap sets colour, pattern, stamp and ink, leaving the café's name and reward
 * alone. Most owners stop here.
 */
export const LOOKS: { key: string; name: string; look: CardLook }[] = [
  { key: "espresso", name: "Espresso bar", look: { brandColor: "#3e2a20", pattern: "beans", stampStyle: "cup", stampLook: "classic", stampColor: null } },
  { key: "punch", name: "Punch card", look: { brandColor: "#1f4d3a", pattern: "scallops", stampStyle: "cup", stampLook: "punched", stampColor: null } },
  { key: "bakery", name: "Corner bakery", look: { brandColor: "#a84b5c", pattern: "gingham", stampStyle: "croissant", stampLook: "inked", stampColor: null } },
  { key: "matcha", name: "Matcha bar", look: { brandColor: "#3f5a2f", pattern: "waves", stampStyle: "leaf", stampLook: "floating", stampColor: "#f7f2e9" } },
  { key: "night", name: "Night owl", look: { brandColor: "#1d1e22", pattern: "dots", stampStyle: "moon", stampLook: "floating", stampColor: "#d49a2a" } },
  { key: "seaside", name: "Seaside", look: { brandColor: "#24506b", pattern: "sunburst", stampStyle: "sun", stampLook: "classic", stampColor: null } },
  { key: "sweet", name: "Sweet spot", look: { brandColor: "#5b2a4a", pattern: "confetti", stampStyle: "icecream", stampLook: "floating", stampColor: "#e8a39a" } },
  { key: "diner", name: "Retro diner", look: { brandColor: "#a5462a", pattern: "checker", stampStyle: "donut", stampLook: "inked", stampColor: null } },
];

export function lookOf(d: CardDesign): CardLook {
  return { brandColor: d.brandColor, stampStyle: d.stampStyle, pattern: d.pattern, stampLook: d.stampLook, stampColor: d.stampColor };
}

export function sameLook(a: CardLook, b: CardLook): boolean {
  return a.brandColor.toLowerCase() === b.brandColor.toLowerCase() && a.stampStyle === b.stampStyle && a.pattern === b.pattern && a.stampLook === b.stampLook && (a.stampColor ?? "").toLowerCase() === (b.stampColor ?? "").toLowerCase();
}

export const REWARD_IDEAS = ["Any drink, on us", "A free coffee", "A pastry of your choice", "Any drink, any size"];

/** Example cafés shown in the landing-page carousel. `?style=<key>` on /start starts from one. */
export const PRESETS: Record<string, Omit<CardDesign, keyof DesignImages> & { initials: string; member: string; demoStamps: number }> = {
  maple: { name: "Maple & Bean", initials: "M&B", brandColor: "#3e2a20", stampStyle: "cup", pattern: "beans", stampLook: "classic", stampColor: null, stampsRequired: 10, rewardText: "Any drink, on us", welcomeStamps: 2, member: "Maya", demoStamps: 6 },
  moss: { name: "Moss Matcha", initials: "MM", brandColor: "#3f5a2f", stampStyle: "leaf", pattern: "waves", stampLook: "floating", stampColor: "#f7f2e9", stampsRequired: 8, rewardText: "A free matcha latte", welcomeStamps: 1, member: "Jordan", demoStamps: 3 },
  petit: { name: "Petit Four", initials: "P4", brandColor: "#a84b5c", stampStyle: "croissant", pattern: "gingham", stampLook: "inked", stampColor: null, stampsRequired: 10, rewardText: "A pastry of your choice", welcomeStamps: 2, member: "Ahmed", demoStamps: 8 },
  night: { name: "Night Owl Roasters", initials: "NO", brandColor: "#1d1e22", stampStyle: "moon", pattern: "dots", stampLook: "floating", stampColor: "#d49a2a", stampsRequired: 10, rewardText: "Any filter coffee", welcomeStamps: 2, member: "Priya", demoStamps: 4 },
  harbour: { name: "Harbour Tea Co.", initials: "HT", brandColor: "#24506b", stampStyle: "sun", pattern: "scallops", stampLook: "classic", stampColor: null, stampsRequired: 12, rewardText: "A free pot of tea", welcomeStamps: 2, member: "Luc", demoStamps: 9 },
  sunny: { name: "Sunny Side", initials: "SS", brandColor: "#b9561a", stampStyle: "donut", pattern: "sunburst", stampLook: "punched", stampColor: null, stampsRequired: 8, rewardText: "A free fresh juice", welcomeStamps: 1, member: "Sam", demoStamps: 2 },
};

export function presetDesign(key: string | undefined | null): CardDesign | null {
  const p = key ? PRESETS[key] : undefined;
  if (!p) return null;
  return { name: "", brandColor: p.brandColor, stampStyle: p.stampStyle, pattern: p.pattern, stampLook: p.stampLook, stampColor: p.stampColor, ...NO_IMAGES, stampsRequired: p.stampsRequired, rewardText: p.rewardText, welcomeStamps: p.welcomeStamps };
}

/** "Maple & Bean" → "M&B", "Harbour Tea Co." → "HT", "Blue" → "B". */
export function initialsFor(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}& ]/gu, " ").split(/\s+/).filter((w) => w && !/^(co|the|cafe|café)$/i.test(w));
  if (words.length === 0) return "";
  if (words.includes("&") && words.length >= 3) return `${words[0][0]}&${words[words.length - 1][0]}`.toUpperCase();
  return words.filter((w) => w !== "&").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export const cardDesignSchema = z.object({
  name: z.string().trim().min(2, "Add your café's name").max(60, "Name is too long"),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"),
  stampStyle: z.enum(STAMP_STYLES),
  pattern: z.enum(CARD_PATTERNS),
  stampLook: z.enum(STAMP_LOOKS),
  stampColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),
  logoUrl: z.string().url().nullable(),
  coverUrl: z.string().url().nullable(),
  photoMood: z.enum(PHOTO_MOODS),
  stampImageUrl: z.string().url().nullable(),
  stampsRequired: z.coerce.number().int().min(3, "At least 3 stamps").max(30, "At most 30 stamps"),
  rewardText: z.string().trim().min(2, "Describe the reward").max(80, "Keep it under 80 characters"),
  welcomeStamps: z.coerce.number().int().min(0).max(5),
});
