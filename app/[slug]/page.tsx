import Link from "next/link";
import { DEMO_SHOP_SLUG } from "@/lib/site";
import { smsEnabled } from "@/lib/sms/verify";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { resolveCard } from "@/lib/db/queries/cards";
import { readCardCookie } from "@/lib/cookies/card-cookie";
import { detectPlatform } from "@/lib/ua";
import { StampGrid } from "@/components/stamp-grid";
import { WalletButtons } from "@/components/wallet-buttons";
import { ShopHeader } from "./shop-header";
import { issueApple, issueGoogle, joinShop } from "./actions";
import { JoinForm } from "./join-form";
import { consentWording } from "@/lib/domain/consent";
import { bonusStampPositions, rewardTiers, statusLine } from "@/lib/domain/tiers";
import { brandGradient } from "@/lib/color";
import { getEnv } from "@/lib/env";
import { isGoogleConfigured } from "@/lib/wallet/google";
import { AppleWalletBadge, GoogleWalletBadge } from "@/components/wallet-badges";
import { Qr } from "@/components/qr";
import { PRODUCT_NAME } from "@/lib/site";
import { googleSignInEnabled } from "@/lib/auth/providers";

export default async function ShopLandingPage({ params, searchParams }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const shop = await getShopBySlug(db, slug);
  if (!shop) notFound();
  const pub = publicShop(shop);
  const platform = detectPlatform((await headers()).get("user-agent"));
  const then = typeof sp.then === "string" ? sp.then : undefined;
  const token = typeof sp.t === "string" ? sp.t : undefined;
  const error = typeof sp.error === "string" ? sp.error : undefined;

  const tiers = rewardTiers(shop);
  const bonus = tiers.slice(0, -1);
  const cookieCard = await readCardCookie(shop.id);
  const existing = cookieCard ? await resolveCard(db, shop.id, cookieCard) : null;
  // New visitors see the head start they'll get; returning ones see their real count.
  const stamps = existing?.stamps ?? Math.min(shop.welcomeStamps, shop.stampsRequired - 1);
  const phones = smsEnabled() && slug !== DEMO_SHOP_SLUG;

  const onApple = issueApple.bind(null, slug, then, token);
  const onGoogle = issueGoogle.bind(null, slug, then, token);
  const onJoin = joinShop.bind(null, slug, then, token);
  // On a phone whose wallet we support, one tap adds the card (details later, on the card).
  const instant = !then && (platform === "ios" || (platform === "android" && isGoogleConfigured()));
  const googleHref = (web: boolean) => {
    if (!googleSignInEnabled()) return undefined;
    const p = new URLSearchParams({ do: "join" });
    if (web) p.set("platform", "web");
    if (then === "scan" && token) { p.set("then", "scan"); p.set("t", token); }
    return `/${slug}/google?${p}`;
  };

  return (
    <main className="mx-auto flex w-full max-w-[430px] flex-1 flex-col px-5 pb-7 pt-10">
      <ShopHeader shop={pub} subtitle="Loyalty card" />

      {/* Hero card */}
      <section className="relative mt-7 overflow-hidden rounded-[22px] px-6 pb-6 pt-[26px] text-white shadow-[0_18px_40px_-22px_rgba(18,18,18,0.7),0_2px_6px_rgba(18,18,18,0.06)]" style={{ background: brandGradient(shop.brandColor) }}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-xs font-medium uppercase tracking-[0.1em] text-white/70">Collect {shop.stampsRequired} stamps</p>
            <p className="font-heading text-[clamp(30px,9vw,38px)] font-semibold leading-[1.05] tracking-[-0.015em] [text-wrap:balance]">{shop.rewardText}</p>
            {bonus.length > 0 && (
              <p className="pt-1 text-[12.5px] leading-snug text-white/70">Plus along the way: {bonus.map((t) => `${t.reward} at ${t.stamps} stamps`).join(", ")}</p>
            )}
          </div>
          <div className="flex-none pt-1 text-right">
            <p className="text-[26px] font-semibold leading-none tracking-[-0.02em]">{stamps}<span className="text-[17px] font-medium text-white/55">/{shop.stampsRequired}</span></p>
            <p className="pt-1 text-[11px] uppercase tracking-[0.08em] text-white/55">stamps</p>
          </div>
        </div>

        <div className="mt-[22px] rounded-2xl bg-white/[0.97] px-5 pb-4 pt-5 text-ink shadow-[inset_0_0_0_1px_rgba(255,255,255,0.6)]">
          <StampGrid stamps={stamps} total={shop.stampsRequired} color={shop.brandColor} style={shop.stampStyle} imageUrl={shop.stampImageUrl} milestones={bonusStampPositions(shop)} emptyStyle="dashed" className="justify-items-center gap-x-2.5 gap-y-3.5" />
          <p className="mt-4 border-t border-line pt-3.5 text-center text-[12.5px] leading-[1.45] text-ink-muted">{statusLine(stamps, existing?.pendingRewards ?? [], tiers)}</p>
        </div>
      </section>

      <hr className="my-[30px] border-0 border-t border-line" />

      {error === "rate_limited" && <p className="mb-4 text-sm text-danger">Too many new cards from this network. Try again later.</p>}
      {sp.gerr === "failed" && <p className="mb-4 text-sm text-danger">Google sign-in didn&rsquo;t work. Try again, or fill in the form.</p>}

      {existing ? (
        <>
          <div className="flex flex-col gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Welcome back</h1>
            <p className="text-[15px] leading-[1.55] text-ink-soft [text-wrap:pretty]">You already have a card here. Open it, or add it to your wallet.</p>
          </div>
          <div className="flex flex-col gap-2.5 pt-[22px]">
            <Link href={`/${slug}/card/${existing.id}`} className="flex h-[54px] items-center justify-center rounded-[14px] bg-ink text-[15.5px] font-semibold text-white shadow-[0_1px_2px_rgba(18,18,18,0.18)] transition-colors hover:bg-black">Open my card</Link>
            <WalletButtons platform={platform} onApple={onApple} onGoogle={onGoogle} compact layout="stack" />
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col gap-2.5">
            <h1 className="text-[22px] font-semibold tracking-[-0.015em]">Get your card</h1>
            <p className="text-[15px] leading-[1.55] text-ink-soft [text-wrap:pretty]">
              It lives in your phone&rsquo;s wallet and updates every time you get a stamp. No app needed.{shop.welcomeStamps > 0 ? (phones ? ` Add your number and email afterwards for ${shop.welcomeStamps} free ${shop.welcomeStamps === 1 ? "stamp" : "stamps"}.` : ` Add your email afterwards for ${shop.welcomeStamps} free ${shop.welcomeStamps === 1 ? "stamp" : "stamps"}.`) : ""}
            </p>
          </div>
          {instant ? (
            <div className="flex flex-col gap-3 pt-[22px]">
              <a href={`/${slug}/add`} className="flex justify-center transition-transform active:scale-[0.98]" aria-label={platform === "ios" ? "Add to Apple Wallet" : "Add to Google Wallet"}>
                {platform === "ios" ? <AppleWalletBadge height={56} /> : <GoogleWalletBadge height={56} />}
              </a>
              <p className="text-center text-[12.5px] leading-[1.5] text-ink-muted">
                By adding the card you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
              </p>
              <details className="mt-2 rounded-2xl border border-line bg-white p-4">
                <summary className="cursor-pointer text-[14.5px] font-medium text-ink-soft">Rather use a web card with your email?</summary>
                <div className="pt-4">
                  <JoinForm action={onJoin} platform={platform} termsLabel={consentWording("terms", shop.name)} marketingLabel={consentWording("marketing", shop.name)} webOnly googleHref={googleHref(true)} />
                </div>
              </details>
            </div>
          ) : (
            <div className="pt-[22px]">
              <JoinForm action={onJoin} platform={platform} termsLabel={consentWording("terms", shop.name)} marketingLabel={consentWording("marketing", shop.name)} googleHref={googleHref(false)} />
            </div>
          )}
        </>
      )}

      {platform === "other" && (
        <section className="mt-[22px] flex items-center gap-4 rounded-2xl border border-line bg-white p-4">
          <Qr value={`${getEnv().NEXT_PUBLIC_APP_URL}/${slug}`} size={112} label="QR code for this page" className="flex-none !p-0" />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold tracking-[-0.01em]">On a computer?</p>
            <p className="mt-1 text-[13.5px] leading-[1.5] text-ink-soft">Scan this with your phone camera to add the card straight to your wallet.</p>
          </div>
        </section>
      )}

      <p className="flex items-center gap-2 pt-[18px] text-[13px] text-ink-muted">
        <span aria-hidden className="h-1.5 w-1.5 flex-none rounded-full" style={{ background: shop.brandColor }} />
        {shop.stampMode === "barista" ? "Show your card at the counter to get stamped." : "Scan the QR at the counter after each purchase to stamp your card."}
      </p>

      <div className="min-h-10 flex-1" />

      <footer className="flex items-center justify-between gap-3 border-t border-line pt-6 text-[12.5px] text-ink-muted">
        <span>Powered by <Link href="/" className="font-medium text-ink-soft hover:underline">{PRODUCT_NAME}</Link></span>
        <span className="flex gap-3.5"><Link href="/privacy" className="hover:underline">Privacy</Link><Link href="/terms" className="hover:underline">Terms</Link></span>
      </footer>
    </main>
  );
}
