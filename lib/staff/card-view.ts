import type { Card, RewardTier, Shop } from "@/lib/db/schema";
import { bonusStampPositions, rewardTiers } from "@/lib/domain/tiers";
import { canRedeem } from "@/lib/domain/identity";

export type CardView = {
  id: string;
  shortCode: string;
  /** Customer's first name, when they signed up through the form. */
  firstName: string | null;
  stamps: number;
  stampsRequired: number;
  /** Every reward on the card, lowest threshold first (the last one resets the card). */
  tiers: RewardTier[];
  /** 1-based stamp positions that bank a bonus reward. */
  milestones: number[];
  /** Banked, unredeemed reward labels. */
  pendingRewards: string[];
  rewardsAvailable: number;
  /** "none" = no email yet, "unconfirmed" = link not tapped yet. Rewards redeem only when "confirmed". */
  email: "none" | "unconfirmed" | "confirmed";
  /** A confirmed number is saved on the card. */
  hasPhone: boolean;
  /** Confirmed number or confirmed email: rewards can be redeemed. */
  verified: boolean;
  lastStampedAt: string | null;
  duplicate?: boolean;
  rewardEarned?: boolean;
  rewardsEarned?: string[];
  redeemed?: string;
};

export type CardViewExtra = Pick<CardView, "duplicate" | "rewardEarned" | "rewardsEarned" | "redeemed">;

export function toCardView(shop: Pick<Shop, "stampsRequired" | "rewardText" | "rewardTiers">, card: Card, extra: CardViewExtra = {}): CardView {
  return {
    id: card.id,
    shortCode: card.shortCode,
    firstName: card.firstName ?? null,
    stamps: card.stamps,
    stampsRequired: shop.stampsRequired,
    tiers: rewardTiers(shop),
    milestones: bonusStampPositions(shop),
    pendingRewards: card.pendingRewards,
    rewardsAvailable: card.pendingRewards.length,
    email: !card.email ? "none" : card.emailConfirmedAt ? "confirmed" : "unconfirmed",
    hasPhone: !!card.phone,
    verified: canRedeem(card),
    lastStampedAt: card.lastStampedAt ? card.lastStampedAt.toISOString() : null,
    ...extra,
  };
}
