import type { CardDesign } from "@/lib/card-design";
import type { RewardTier } from "@/lib/db/schema";
import { CodePlate, FakeQr, GoogleCard, LockScreenView, StackView, StampCard } from "@/components/stamp-card";

export type PreviewView = "apple" | "google" | "stack" | "lock";

type Props = {
  design: CardDesign;
  /** Stamps shown as collected. Defaults to the welcome stamps, i.e. a brand-new card. */
  stamps?: number;
  /** Bonus rewards along the way (settings only). */
  rewardTiers?: RewardTier[];
  /** Index of a stamp that just landed; it plays the stamp animation. */
  justStamped?: number | null;
  view?: PreviewView;
  /** Leave out the QR (small screens, tiles). */
  compact?: boolean;
  /** Show or hide the QR by screen size. */
  qrClassName?: string;
  className?: string;
};

/** A design as customers will see it: as an Apple or Google pass, in a stack of passes, or on the lock screen. */
export function CardPreview({ design, stamps, rewardTiers, justStamped = null, view = "apple", compact = false, qrClassName = "", className = "" }: Props) {
  const total = Math.max(1, design.stampsRequired);
  const have = Math.min(stamps ?? design.welcomeStamps, total);
  // A full card is one with its reward waiting.
  const pending = have >= total ? [design.rewardText.trim() || "Your reward"] : [];
  const state = { shop: { ...design, rewardTiers }, stamps: have, pending, justStamped };
  if (view === "google") return <GoogleCard {...state} className={className} />;
  if (view === "stack") return <StackView {...state} className={className} />;
  if (view === "lock") return <LockScreenView {...state} className={className} />;
  return (
    <StampCard {...state} className={className}>
      {!compact && <div className={`px-4 pb-5 ${qrClassName}`}><CodePlate code={<p className="mt-1.5 font-mono text-[10px] tracking-wider text-neutral-600">K7M-2QX</p>}><FakeQr /></CodePlate></div>}
    </StampCard>
  );
}
