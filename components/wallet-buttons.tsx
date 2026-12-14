import type { Platform } from "@/lib/ua";
import { AppleWalletBadge, GoogleWalletBadge } from "./wallet-badges";

type Action = (formData: FormData) => void | Promise<void>;

/**
 * Wallet CTAs, ordered for the visitor's platform. Each is a form so the server action can create the card,
 * set the cookie, and redirect to the pass in one round-trip.
 * `layout="stack"` renders one full-width row per option (shop landing page); "row" wraps them inline.
 */
export function WalletButtons({ platform, onApple, onGoogle, onWeb, compact = false, layout = "row" }: { platform: Platform; onApple: Action; onGoogle: Action; onWeb?: Action; compact?: boolean; layout?: "row" | "stack" }) {
  const stack = layout === "stack";
  const badge = { height: stack ? 56 : 48 };
  const apple = (
    <form action={onApple} key="apple" className={stack ? "flex justify-center" : undefined}>
      <button type="submit" className="block transition-transform active:scale-[0.98]" aria-label="Add to Apple Wallet"><AppleWalletBadge {...badge} /></button>
    </form>
  );
  const google = (
    <form action={onGoogle} key="google" className={stack ? "flex justify-center" : undefined}>
      <button type="submit" className="block transition-transform active:scale-[0.98]" aria-label="Add to Google Wallet"><GoogleWalletBadge {...badge} /></button>
    </form>
  );
  const web = onWeb ? (
    <form action={onWeb} key="web">
      <button
        type="submit"
        className={
          stack
            ? "flex h-[54px] w-full items-center justify-center rounded-[14px] border border-line bg-white text-[15.5px] font-semibold text-ink transition-colors hover:border-ink-muted hover:bg-surface-muted"
            : "inline-flex h-12 items-center rounded-lg border border-line bg-paper px-4 text-[15px] font-medium text-ink hover:bg-accent-soft/50"
        }
      >
        Save as web card
      </button>
    </form>
  ) : null;

  // Primary wallet for the platform first. Stacked: wallets together, web card last; inline: web card next to the primary wallet.
  const [primary, secondary] = platform === "android" ? [google, apple] : [apple, google];
  const order = stack ? [primary, compact ? null : secondary, web] : platform === "ios" || platform === "android" ? [primary, web, compact ? null : secondary] : [apple, google, web];
  return <div className={stack ? "flex flex-col gap-2.5" : "flex flex-wrap items-center gap-3"}>{order}</div>;
}

/**
 * Wallet links for a card that already exists (the web card page): plain links to the pass, no form
 * round-trip. A pass already in Apple Wallet says so; tapping it again just shows the same pass, since
 * Wallet matches it by serial number and never adds a second copy.
 */
export function WalletLinks({ platform, cardId, inAppleWallet }: { platform: Platform; cardId: string; inAppleWallet: boolean }) {
  const apple = inAppleWallet ? (
    <a key="apple" href={`/api/cards/${cardId}/apple-pass`} className="inline-flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-4 text-[15px] font-medium text-ink">
      <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-ok text-[12px] text-white">✓</span> In your Apple Wallet
    </a>
  ) : (
    <a key="apple" href={`/api/cards/${cardId}/apple-pass`} className="block transition-transform active:scale-[0.98]" aria-label="Add to Apple Wallet"><AppleWalletBadge height={48} /></a>
  );
  const google = (
    <a key="google" href={`/api/cards/${cardId}/google-save`} className="block transition-transform active:scale-[0.98]" aria-label="Add to Google Wallet"><GoogleWalletBadge height={48} /></a>
  );
  const order = platform === "ios" ? [apple] : platform === "android" ? [google] : [apple, google];
  return <div className="flex flex-wrap items-center gap-3">{order}</div>;
}
