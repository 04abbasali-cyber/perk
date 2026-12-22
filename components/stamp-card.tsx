import { useId, type ReactNode } from "react";
import { HERO_H, HERO_W, PANEL_PAPER, renderCardArtSvg, resolveStampInk } from "@/lib/card-art";
import type { CardDesign } from "@/lib/card-design";
import { mutedOn, readableOn } from "@/lib/color";
import type { RewardTier } from "@/lib/db/schema";
import { bonusStampPositions, nextReward, rewardTiers, stampsLabel, statusLine, summarizeRewards } from "@/lib/domain/tiers";
import { StampIcon } from "@/components/stamp-grid";

/** What a café's card looks like. A saved shop and a design that isn't saved yet both fit. */
export type CardFace = Pick<CardDesign, "name" | "logoUrl" | "brandColor" | "stampStyle" | "pattern" | "stampLook" | "stampColor" | "coverUrl" | "photoMood" | "stampImageUrl" | "stampsRequired" | "rewardText"> & { rewardTiers?: RewardTier[] };

type State = {
  shop: CardFace;
  stamps: number;
  /** Rewards banked and waiting. */
  pending?: string[];
  /** Index of a stamp that just landed; it plays the stamp animation. */
  justStamped?: number | null;
};

/** Everything the card's text says, worked out once so the web card and the passes agree. */
function facts({ shop, stamps, pending = [] }: State) {
  const program = { stampsRequired: Math.max(1, shop.stampsRequired), rewardText: shop.rewardText.trim() || "Your reward", rewardTiers: shop.rewardTiers ?? [] };
  const have = Math.max(0, Math.min(stamps, program.stampsRequired));
  const next = nextReward(have, program);
  const tiers = rewardTiers(program);
  return {
    name: shop.name.trim() || "Your café",
    total: program.stampsRequired,
    have,
    ready: pending.length > 0,
    pending: summarizeRewards(pending),
    rewardLabel: tiers.length > 1 ? "Next reward" : "Reward",
    reward: next.reward,
    togo: stampsLabel(next.left),
    status: statusLine(have, pending, tiers),
    milestones: bonusStampPositions(program),
  };
}

const LABEL = "block text-[10.5px] font-semibold uppercase tracking-[0.1em]";

/** The stamps, drawn by the same code as the wallet passes. */
export function CardArt({ shop, stamps, milestones, justStamped = null, tall = false, className = "" }: State & { milestones?: number[]; tall?: boolean; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const total = Math.max(1, shop.stampsRequired);
  const have = Math.max(0, Math.min(stamps, total));
  const art = renderCardArtSvg({
    brandColor: shop.brandColor, pattern: shop.pattern, stampLook: shop.stampLook, stampColor: shop.stampColor, stampStyle: shop.stampStyle,
    stamps: have, total, milestones: milestones ?? facts({ shop, stamps }).milestones, coverHref: shop.coverUrl, photoMood: shop.photoMood,
    stampImageHref: shop.stampImageUrl, animateIndex: justStamped, idPrefix: `ca${uid}`, ...(tall ? { width: HERO_W, height: HERO_H } : {}),
  });
  return (
    <div role="img" aria-label={`${have} of ${total} stamps`} className={`w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${tall ? "aspect-[1032/812]" : "aspect-[375/144]"} ${className}`} dangerouslySetInnerHTML={{ __html: art }} />
  );
}

/** The café's logo as the pass shows it: its own shape, or the stamp on a paper disc when there's no logo. */
export function CafeMark({ shop, round = false, className = "h-10" }: { shop: Pick<CardFace, "logoUrl" | "brandColor" | "stampStyle" | "stampImageUrl">; round?: boolean; className?: string }) {
  if (shop.logoUrl) {
    return round
      // eslint-disable-next-line @next/next/no-img-element
      ? <span className={`grid aspect-square flex-none place-items-center overflow-hidden rounded-full bg-[#fdfbf6] ${className}`}><img src={shop.logoUrl} alt="" className="h-full w-full object-contain p-[14%]" /></span>
      // eslint-disable-next-line @next/next/no-img-element
      : <img src={shop.logoUrl} alt="" className={`w-auto max-w-[128px] flex-none rounded-md object-contain ${className}`} />;
  }
  return (
    <span className={`grid aspect-square flex-none place-items-center overflow-hidden rounded-full ${className}`} style={{ background: PANEL_PAPER.classic, color: resolveStampInk({ brandColor: shop.brandColor, stampLook: "classic", stampColor: null }) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {shop.stampImageUrl ? <img src={shop.stampImageUrl} alt="" className="h-full w-full object-contain p-[12%]" /> : <StampIcon style={shop.stampStyle} className="h-[62%] w-[62%]" />}
    </span>
  );
}

function PassHead({ shop, stamps, pending }: State) {
  const x = facts({ shop, stamps, pending });
  return (
    <div className="flex items-center justify-between gap-3 px-4 pb-2.5 pt-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <CafeMark shop={shop} />
        <span className="truncate text-[17px] font-medium leading-tight">{x.name}</span>
      </div>
      <span className="flex-none text-right">
        <span className={LABEL} style={{ color: mutedOn(shop.brandColor) }}>{x.ready ? "Reward" : "Stamps"}</span>
        <span className="block text-[20px] leading-tight">{x.ready ? "Ready" : `${x.have}/${x.total}`}</span>
      </span>
    </div>
  );
}

const PASS = "relative isolate overflow-hidden";

/**
 * A café's stamp card as it looks in Apple Wallet: logo and name, the count, the art, then the reward and
 * what's left to it. The one card used on every page, so what an owner designs is what a customer holds.
 * `children` go underneath, where the pass has its QR. Server-safe.
 */
export function StampCard({ children, className = "", milestones, ...state }: State & { milestones?: number[]; children?: ReactNode; className?: string }) {
  const { shop } = state;
  const x = facts(state);
  const muted = { color: mutedOn(shop.brandColor) };
  return (
    <section
      aria-label={`${x.name} stamp card`}
      className={`${PASS} rounded-[20px] shadow-[0_1px_2px_rgba(24,41,31,0.2),0_28px_50px_-22px_rgba(24,41,31,0.55)] ${className}`}
      style={{ background: shop.brandColor, color: readableOn(shop.brandColor) }}
    >
      <PassHead {...state} />
      <CardArt {...state} milestones={milestones} />
      <dl className="flex items-start justify-between gap-5 px-4 pb-4 pt-2.5">
        <div className="min-w-0">
          <dt className={LABEL} style={muted}>{x.ready ? "Ready to redeem" : x.rewardLabel}</dt>
          <dd className="text-[16px] leading-snug">{x.ready ? x.pending : x.reward}</dd>
        </div>
        <div className="flex-none text-right">
          <dt className={LABEL} style={muted}>{x.ready ? "Stamps" : "To go"}</dt>
          <dd className="text-[16px] leading-snug">{x.ready ? `${x.have}/${x.total}` : x.togo}</dd>
        </div>
      </dl>
      {children}
    </section>
  );
}

/** The white square a pass puts its code on. */
export function CodePlate({ children, code }: { children: ReactNode; code?: ReactNode }) {
  return (
    <div className="mx-auto w-fit rounded-2xl bg-white px-3 pb-2.5 pt-3 text-center text-neutral-900">
      {children}
      {code}
    </div>
  );
}

/** The same card as Google Wallet lays it out: facts first, QR in the middle, a tall picture at the bottom. */
export function GoogleCard({ className = "", ...state }: State & { className?: string }) {
  const { shop } = state;
  const x = facts(state);
  const muted = { color: mutedOn(shop.brandColor) };
  return (
    <section aria-label={`${x.name} card in Google Wallet`} className={`${PASS} rounded-[26px] shadow-[0_28px_50px_-22px_rgba(24,41,31,0.55)] ${className}`} style={{ background: shop.brandColor, color: readableOn(shop.brandColor) }}>
      <div className="flex items-center gap-3 px-5 pb-3 pt-4">
        <CafeMark shop={shop} round className="h-9" />
        <span className="truncate text-[15px] font-medium">{x.name}</span>
      </div>
      <div className="h-px opacity-20" style={{ background: "currentColor" }} />
      <dl className="grid grid-cols-2 gap-y-3 px-5 pb-4 pt-3.5 text-[15px]">
        <div><dt className="text-[12px]" style={muted}>Stamps</dt><dd>{x.have} / {x.total}</dd></div>
        <div className="text-right"><dt className="text-[12px]" style={muted}>To go</dt><dd>{x.togo}</dd></div>
        <div className="col-span-2"><dt className="text-[12px]" style={muted}>{x.ready ? "Ready to redeem" : x.rewardLabel}</dt><dd className="truncate">{x.ready ? x.pending : x.reward}</dd></div>
      </dl>
      <div className="mx-auto w-fit rounded-2xl bg-white p-3"><FakeQr className="h-[76px] w-[76px]" /></div>
      <CardArt {...state} tall className="mt-3" />
    </section>
  );
}

/** A wallet with a few passes in it: only the top edge of the café's card shows, so the header has to do the work. */
export function StackView(state: State & { className?: string }) {
  const { shop, className = "" } = state;
  const ghost = "rounded-[14px] px-4 pt-3 text-[13px] font-medium text-white/80";
  return (
    <div className={`overflow-hidden rounded-[28px] bg-[#101411] px-3 pt-5 ${className}`} role="img" aria-label={`The ${facts(state).name} card in a stack of wallet passes`}>
      <p className="px-2 pb-3 text-[22px] font-semibold text-white">Wallet</p>
      <div className={`${ghost} h-24 bg-[#46525c]`}>Transit</div>
      <div className={`${ghost} -mt-12 h-24 bg-[#7a6a52]`}>Library</div>
      <div className="-mt-12 h-[88px] rounded-[14px] shadow-[0_-6px_16px_rgba(0,0,0,0.25)]" style={{ background: shop.brandColor, color: readableOn(shop.brandColor) }}><PassHead {...state} /></div>
      <div className={`${ghost} relative -mt-6 h-32 rounded-b-none bg-[#39424e] shadow-[0_-6px_16px_rgba(0,0,0,0.25)]`}>Boarding pass</div>
    </div>
  );
}

/** What lands on the lock screen after a stamp, with the café's own icon beside it. */
export function LockScreenView(state: State & { className?: string; /** An offer, in place of the stamp status. */ message?: string }) {
  const { shop, className = "" } = state;
  const base = facts(state);
  const x = { ...base, status: state.message ?? base.status };
  return (
    <div
      className={`flex min-h-[340px] flex-col items-center rounded-[28px] px-3.5 pb-6 pt-9 text-white ${className}`}
      style={{ background: `linear-gradient(165deg, color-mix(in srgb, ${shop.brandColor} 55%, #e9c9a2), color-mix(in srgb, ${shop.brandColor} 80%, #0d1512))` }}
      role="img"
      aria-label={`Lock screen message from ${x.name}: ${x.status}`}
    >
      <p className="text-[15px] font-medium opacity-90">Tuesday 9 June</p>
      <p className="text-[72px] font-semibold leading-none tracking-[-0.03em]">9:41</p>
      <div className="mt-auto flex w-full items-center gap-3 rounded-[22px] bg-white/85 p-3 text-left text-neutral-900 shadow-lg backdrop-blur">
        <span className="grid h-10 w-10 flex-none place-items-center overflow-hidden rounded-[10px]" style={{ background: shop.logoUrl ? PANEL_PAPER.classic : shop.brandColor }}>
          <CafeMark shop={shop} round={!!shop.logoUrl} className={shop.logoUrl ? "h-10" : "h-[72%]"} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2"><b className="truncate text-[14px] font-semibold">{x.name}</b><span className="flex-none text-[12px] text-neutral-500">now</span></span>
          <span className="block text-[14px] leading-snug">{x.status}</span>
        </span>
      </div>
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
  const finder = (x: number, y: number) => x < 8 && y < 8;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (finder(x, y) || finder(n - 1 - x, y) || finder(x, n - 1 - y)) continue;
    if (rand() < 0.48) cells.push(`M${x} ${y}h1v1h-1z`);
  }
  const eye = (x: number, y: number) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return { cells: cells.join(""), eyes: `${eye(0, 0)}${eye(n - 7, 0)}${eye(0, n - 7)}` };
})();

export function FakeQr({ className = "h-[92px] w-[92px]" }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${QR_N} ${QR_N}`} className={`mx-auto ${className}`} aria-hidden shapeRendering="crispEdges">
      <path d={QR_PATHS.cells} fill="#111" />
      <path d={QR_PATHS.eyes} fill="#111" fillRule="evenodd" />
    </svg>
  );
}
