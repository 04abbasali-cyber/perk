import type { CSSProperties } from "react";
import { StampIcon } from "@/components/stamp-grid";
import { initialsFor, type CardDesign } from "@/lib/card-design";
import { readableOn, shadeHex } from "@/lib/color";

type Props = {
  design: CardDesign;
  /** Stamps shown as collected. Defaults to the welcome stamps, i.e. a brand-new card. */
  stamps?: number;
  member?: string;
  logoUrl?: string | null;
  /** Index of a stamp that just landed; it plays the stamp animation. */
  justStamped?: number | null;
  className?: string;
};

/** The wallet pass as a customer will see it. Server-safe; used by the designer, onboarding and settings. */
export function CardPreview({ design, stamps, member = "Maya", logoUrl, justStamped = null, className = "" }: Props) {
  const total = Math.max(1, design.stampsRequired);
  const have = Math.min(stamps ?? design.welcomeStamps, total);
  const fg = readableOn(design.brandColor);
  const dark = fg === "#ffffff";
  const name = design.name.trim() || "Your café";
  const initials = initialsFor(design.name) || "☕";
  const cols = total <= 5 ? total : total <= 12 ? Math.ceil(total / 2) : 6;
  const ready = have >= total;
  const style = {
    "--card-bg": design.brandColor,
    "--card-fg": fg,
    background: `linear-gradient(165deg, ${shadeHex(design.brandColor, dark ? 0.06 : 0)} 0%, ${shadeHex(design.brandColor, -0.22)} 100%)`,
    color: fg,
  } as CSSProperties;
  return (
    <div className={`relative overflow-hidden rounded-[22px] p-5 shadow-[0_24px_50px_-18px_rgba(24,41,31,0.45)] ${className}`} style={style} role="img" aria-label={`${name} stamp card, ${have} of ${total} stamps`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-xl font-heading text-[15px] font-semibold" style={{ background: `color-mix(in srgb, ${fg} 16%, transparent)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoUrl ? <img src={logoUrl} alt="" className="h-full w-full object-contain" /> : initials}
          </span>
          <span className="truncate font-heading text-lg leading-tight">{name}</span>
        </div>
        <span className="flex-none text-right">
          <span className="block text-[10px] font-medium uppercase tracking-[0.14em] opacity-70">Stamps</span>
          <span className="block font-mono text-lg leading-none">{have}/{total}</span>
        </span>
      </div>

      <div className="mt-4 grid gap-2 rounded-2xl p-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, background: "rgba(0,0,0,0.16)" }}>
        {Array.from({ length: total }, (_, i) => {
          const filled = i < have;
          const last = i === total - 1;
          return (
            <span
              key={`${i}-${filled}`}
              className={`grid aspect-square place-items-center rounded-full text-[10px] font-semibold uppercase ${filled && justStamped === i ? "animate-stamp-in" : ""}`}
              style={filled ? { background: fg, color: design.brandColor } : { border: `1.5px dashed color-mix(in srgb, ${fg} 45%, transparent)`, color: `color-mix(in srgb, ${fg} 75%, transparent)` }}
            >
              {filled ? <StampIcon style={design.stampStyle} className="h-[58%] w-[58%]" /> : last ? "Free" : null}
            </span>
          );
        })}
      </div>

      <div className="mt-4 flex items-end justify-between gap-4 text-sm">
        <div className="min-w-0">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] opacity-70">{ready ? "Ready to redeem" : "Reward"}</p>
          <p className="truncate">{design.rewardText.trim() || "Your reward"}</p>
        </div>
        <div className="flex-none text-right">
          <p className="text-[10px] font-medium uppercase tracking-[0.14em] opacity-70">Member</p>
          <p>{member}</p>
        </div>
      </div>
    </div>
  );
}
