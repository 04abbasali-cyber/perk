import { z } from "zod";
import { STAMP_STYLES, type StampStyle } from "@/lib/db/schema";

/**
 * Everything that decides how a café's stamp card looks and works, in one shape. Shared by the
 * public designer (/start), onboarding and dashboard settings, so a card designed before sign-up
 * is exactly the card that goes live.
 */
export type CardDesign = {
  name: string;
  brandColor: string;
  stampStyle: StampStyle;
  stampsRequired: number;
  rewardText: string;
  welcomeStamps: number;
};

export const DEFAULT_DESIGN: CardDesign = {
  name: "",
  brandColor: "#3e2a20",
  stampStyle: "cup",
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

export const REWARD_IDEAS = ["Any drink, on us", "A free coffee", "A pastry of your choice", "Any drink, any size"];

/** Example cafés shown in the landing-page carousel. `?style=<key>` on /start starts from one. */
export const PRESETS: Record<string, CardDesign & { initials: string; member: string; demoStamps: number }> = {
  maple: { name: "Maple & Bean", initials: "M&B", brandColor: "#3e2a20", stampStyle: "cup", stampsRequired: 10, rewardText: "Any drink, on us", welcomeStamps: 2, member: "Maya", demoStamps: 6 },
  moss: { name: "Moss Matcha", initials: "MM", brandColor: "#3f5a2f", stampStyle: "heart", stampsRequired: 8, rewardText: "A free matcha latte", welcomeStamps: 1, member: "Jordan", demoStamps: 3 },
  petit: { name: "Petit Four", initials: "P4", brandColor: "#a84b5c", stampStyle: "star", stampsRequired: 10, rewardText: "A pastry of your choice", welcomeStamps: 2, member: "Ahmed", demoStamps: 8 },
  night: { name: "Night Owl Roasters", initials: "NO", brandColor: "#1d1e22", stampStyle: "check", stampsRequired: 10, rewardText: "Any filter coffee", welcomeStamps: 2, member: "Priya", demoStamps: 4 },
  harbour: { name: "Harbour Tea Co.", initials: "HT", brandColor: "#24506b", stampStyle: "cup", stampsRequired: 12, rewardText: "A free pot of tea", welcomeStamps: 2, member: "Luc", demoStamps: 9 },
  sunny: { name: "Sunny Side", initials: "SS", brandColor: "#b9561a", stampStyle: "star", stampsRequired: 8, rewardText: "A free fresh juice", welcomeStamps: 1, member: "Sam", demoStamps: 2 },
};

export function presetDesign(key: string | undefined | null): CardDesign | null {
  const p = key ? PRESETS[key] : undefined;
  if (!p) return null;
  return { name: "", brandColor: p.brandColor, stampStyle: p.stampStyle, stampsRequired: p.stampsRequired, rewardText: p.rewardText, welcomeStamps: p.welcomeStamps };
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
  stampsRequired: z.coerce.number().int().min(3, "At least 3 stamps").max(30, "At most 30 stamps"),
  rewardText: z.string().trim().min(2, "Describe the reward").max(80, "Keep it under 80 characters"),
  welcomeStamps: z.coerce.number().int().min(0).max(5),
});
