import { useId } from "react";
import { initialsFor, type CardDesign } from "@/lib/card-design";
import { renderCardArtSvg } from "@/lib/card-art";
import { readableOn } from "@/lib/color";

type Props = {
  design: CardDesign;
  /** Stamps shown as collected. Defaults to the welcome stamps, i.e. a brand-new card. */
  stamps?: number;
  member?: string;
  /** Overrides the design's own logo / photo (e.g. a local preview). */
  logoUrl?: string | null;
  coverUrl?: string | null;
  /** 1-based positions that bank a bonus reward. */
  milestones?: number[];
  /** Index of a stamp that just landed; it plays the stamp animation. */
  justStamped?: number | null;
  /** Leave out the barcode panel (smaller tiles). */
  compact?: boolean;
  className?: string;
};

/**
 * The Apple Wallet pass as a customer will see it: logo and name, stamp count, the card art strip,
 * member and reward, then the barcode. The strip is the same SVG the wallet pass is built from.
 * Server-safe; used by the designer, onboarding and settings.
 */
export function CardPreview({ design, stamps, member = "Maya", logoUrl, coverUrl, milestones, justStamped = null, compact = false, className = "" }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  logoUrl = logoUrl === undefined ? design.logoUrl : logoUrl;
  coverUrl = coverUrl === undefined ? design.coverUrl : coverUrl;
  const total = Math.max(1, design.stampsRequired);
  const have = Math.min(stamps ?? design.welcomeStamps, total);
  const fg = readableOn(design.brandColor);
  const name = design.name.trim() || "Your café";
  const initials = initialsFor(design.name) || "☕";
  const ready = have >= total;
  const art = renderCardArtSvg({
    brandColor: design.brandColor,
    pattern: design.pattern,
    stampLook: design.stampLook,
    stampColor: design.stampColor,
    stampStyle: design.stampStyle,
    stamps: have,
    total,
    milestones,
    coverHref: coverUrl,
    photoMood: design.photoMood,
    stampImageHref: design.stampImageUrl,
    animateIndex: justStamped,
    idPrefix: `cp${uid}`,
  });
  const label = "text-[10px] font-semibold uppercase tracking-[0.12em]";
  return (
    <div
      className={`relative overflow-hidden rounded-[18px] shadow-[0_24px_50px_-18px_rgba(24,41,31,0.45)] ${className}`}
      style={{ background: design.brandColor, color: fg }}
      role="img"
      aria-label={`${name} stamp card, ${have} of ${total} stamps`}
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 flex-none place-items-center overflow-hidden rounded-lg font-heading text-[13px] font-semibold" style={{ background: `color-mix(in srgb, ${fg} 16%, transparent)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logoUrl ? <img src={logoUrl} alt="" className="h-full w-full object-contain" /> : initials}
          </span>
          <span className="truncate text-[17px] font-medium leading-tight">{name}</span>
        </div>
        <span className="flex-none text-right">
          <span className={`block ${label} opacity-80`}>{ready ? "Reward" : "Stamps"}</span>
          <span className="block text-[19px] leading-tight">{ready ? "Ready" : `${have}/${total}`}</span>
        </span>
      </div>

      <div className="aspect-[375/123] w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: art }} />

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 px-4 pb-3.5 pt-2.5">
        <div>
          <p className={`${label} opacity-80`}>Member</p>
          <p className="text-[15px]">{member}</p>
        </div>
        <div className="min-w-0">
          <p className={`${label} opacity-80`}>Reward</p>
          <p className="truncate text-[15px]">{design.rewardText.trim() || "Your reward"}</p>
        </div>
      </div>

      {!compact && (
        <div className="flex justify-center px-4 pb-4">
          <div className="rounded-lg bg-white px-3 pb-1.5 pt-3 text-center">
            <FakeQr />
            <p className="mt-1 font-mono text-[10px] tracking-wider text-neutral-600">K7M-2QX</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** A decorative stand-in for the pass barcode (the real one is the card's own id). Computed once. */
const QR_N = 21;
const QR_PATHS = (() => {
  const n = QR_N;
  const cells: string[] = [];
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const finder = (x: number, y: number) => x < 7 && y < 7;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (finder(x, y) || finder(n - 1 - x, y) || finder(x, n - 1 - y)) continue;
    if (rand() < 0.48) cells.push(`M${x} ${y}h1v1h-1z`);
  }
  const eye = (x: number, y: number) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return { cells: cells.join(""), eyes: `${eye(0, 0)}${eye(n - 7, 0)}${eye(0, n - 7)}` };
})();

function FakeQr() {
  return (
    <svg viewBox={`0 0 ${QR_N} ${QR_N}`} className="mx-auto h-[84px] w-[84px]" aria-hidden shapeRendering="crispEdges">
      <path d={QR_PATHS.cells} fill="#111" />
      <path d={QR_PATHS.eyes} fill="#111" fillRule="evenodd" />
    </svg>
  );
}
