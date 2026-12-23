import Link from "next/link";
import { DEMO_SHOP_SLUG } from "@/lib/site";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { resolveCard } from "@/lib/db/queries/cards";
import { readCardCookie } from "@/lib/cookies/card-cookie";
import { detectPlatform } from "@/lib/ua";
import { StampCard } from "@/components/stamp-card";
import { buttonClass } from "@/components/ui/button";
import { WalletButtons } from "@/components/wallet-buttons";
import { issueApple, issueGoogle, joinShop } from "./actions";
import { JoinForm } from "./join-form";
import { consentWording } from "@/lib/domain/consent";
import { rewardTiers } from "@/lib/domain/tiers";
import { getEnv } from "@/lib/env";
import { isGoogleConfigured } from "@/lib/wallet/google";
import { AppleWalletBadge, GoogleWalletBadge } from "@/components/wallet-badges";
import { Qr } from "@/components/qr";
import { PRODUCT_NAME } from "@/lib/site";
import { googleSignInEnabled } from "@/lib/auth/providers";
import { shopBillingState } from "@/lib/billing/stripe";
import { isPaused, PAUSED_SIGNUP_MESSAGE } from "@/lib/billing/state";

export default async function ShopLandingPage({ params, searchParams }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const shop = await getShopBySlug(db, slug);
  if (!shop) notFound();
  const pub = publicShop(shop);
  const platform = detectPlatform((await headers()).get("user-agent"));
  const error = typeof sp.error === "string" ? sp.error : undefined;

  const bonus = rewardTiers(shop).slice(0, -1);
  const cookieCard = await readCardCookie(shop.id);
  const existing = cookieCard ? await resolveCard(db, shop.id, cookieCard) : null;
  // New visitors see the head start they'll get; returning ones see their real count.
  const stamps = existing?.stamps ?? Math.min(shop.welcomeStamps, shop.stampsRequired - 1);

  const onApple = issueApple.bind(null, slug);
  const onGoogle = issueGoogle.bind(null, slug);
  const onJoin = joinShop.bind(null, slug);
  // On a phone whose wallet we support, one tap adds the card (details later, on the card).
  const instant = platform === "ios" || (platform === "android" && isGoogleConfigured());
  const paused = isPaused(shopBillingState(shop));
  const googleHref = (web: boolean) => {
    if (!googleSignInEnabled()) return undefined;
    const p = new URLSearchParams({ do: "join" });
    if (web) p.set("platform", "web");
    return `/${slug}/google?${p}`;
  };

  const free = `${shop.welcomeStamps} free ${shop.welcomeStamps === 1 ? "stamp" : "stamps"}`;
  const steps = [
    "Add the card. It sits in your phone\u2019s wallet, so there\u2019s no app to get.",
    "Show it when you pay. We stamp it and it updates itself.",
    `${shop.stampsRequired} stamps, and it\u2019s yours: ${shop.rewardText}.`,
  ];

  return (
    <main className="mx-auto flex w-full max-w-[430px] flex-1 flex-col px-5 pb-7 pt-8 lg:max-w-[940px] lg:pt-14">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:items-start lg:gap-16">
        <div>
          {existing ? (
            <>
              <h1 className="text-[clamp(2.1rem,10vw,2.9rem)] leading-[1.02]">Welcome back</h1>
              <p className="mt-2.5 text-[16px] leading-[1.5] text-ink-soft">Your {shop.name} card is right where you left it.</p>
            </>
          ) : (
            <>
              <p className="text-[15px] font-medium text-ink-soft">Collect {shop.stampsRequired} stamps at {shop.name}, get</p>
              <h1 className="mt-1 text-[clamp(2.1rem,10vw,2.9rem)] leading-[1.02] [overflow-wrap:anywhere] [text-wrap:balance]">{shop.rewardText}</h1>
              {bonus.length > 0 && <p className="mt-2.5 text-[15px] leading-[1.5] text-ink-soft">Plus on the way: {bonus.map((t) => `${t.reward} at ${t.stamps} stamps`).join(", ")}.</p>}
            </>
          )}
          <StampCard shop={pub} stamps={stamps} pending={existing?.pendingRewards} className="mt-6" />
        </div>

        <div className="mt-7 lg:mt-0 lg:rounded-[24px] lg:border lg:border-line lg:bg-paper lg:p-7">
          {error === "rate_limited" && <p className="mb-4 text-sm text-danger" role="alert">Too many new cards from this network. Try again later.</p>}
          {sp.gerr === "failed" && <p className="mb-4 text-sm text-danger" role="alert">Google sign-in didn&rsquo;t work. Try again, or fill in the form.</p>}

          {existing ? (
            <div className="flex flex-col gap-3">
              <Link href={`/${slug}/card/${existing.id}`} className={buttonClass("ink", "lg", "h-14 w-full")}>Open my card</Link>
              <WalletButtons platform={platform} onApple={onApple} onGoogle={onGoogle} compact layout="stack" />
            </div>
          ) : paused ? (
            <p className="rounded-2xl border border-line bg-paper px-5 py-4 text-[15px] leading-[1.5] text-ink-soft" role="status">{PAUSED_SIGNUP_MESSAGE}</p>
          ) : instant ? (
            <div className="flex flex-col">
              <a href={`/${slug}/add`} className="flex justify-center transition-transform active:scale-[0.98]" aria-label={platform === "ios" ? "Add to Apple Wallet" : "Add to Google Wallet"}>
                {platform === "ios" ? <AppleWalletBadge height={58} /> : <GoogleWalletBadge height={58} />}
              </a>
              {shop.welcomeStamps > 0 && slug !== DEMO_SHOP_SLUG && <p className="mt-3 text-center text-[15px] text-ink">One tap, then claim your {free}.</p>}
              <p className="mt-1.5 text-center text-[13px] leading-[1.5] text-ink-muted">
                By adding the card you agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.
              </p>
              <details className="group mt-5 border-y border-line">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-4 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                  No wallet on this phone? Use a web card
                  <Chevron />
                </summary>
                <div className="pb-6 pt-1">
                  <JoinForm action={onJoin} platform={platform} termsLabel={consentWording("terms", shop.name)} marketingLabel={consentWording("marketing", shop.name)} webOnly googleHref={googleHref(true)} />
                </div>
              </details>
            </div>
          ) : (
            <>
              {platform === "other" && (
                <section className="mb-6 flex items-center gap-4 border-b border-line pb-6">
                  <Qr value={`${getEnv().NEXT_PUBLIC_APP_URL}/${slug}`} size={112} label="QR code for this page" className="flex-none !p-0" />
                  <div className="min-w-0">
                    <p className="font-heading text-[20px] leading-tight">Quickest on your phone</p>
                    <p className="mt-1.5 text-[14px] leading-[1.5] text-ink-soft">Point your camera here and add the card in one tap. Or sign up below.</p>
                  </div>
                </section>
              )}
              <JoinForm action={onJoin} platform={platform} termsLabel={consentWording("terms", shop.name)} marketingLabel={consentWording("marketing", shop.name)} googleHref={googleHref(false)} />
            </>
          )}
        </div>

        {!existing && (
          <ol className="mt-8 space-y-3.5 lg:col-start-1 lg:mt-0">
            {steps.map((text, i) => (
              <li key={text} className="flex gap-3.5 text-[15px] leading-[1.5] text-ink-soft">
                <span aria-hidden className="grid h-7 w-7 flex-none place-items-center rounded-full border border-ink/25 font-heading text-[15px] text-ink">{i + 1}</span>
                <span className="pt-[3px]">{text}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="min-h-10 flex-1" />

      <footer className="flex items-center justify-between gap-3 border-t border-line pt-6 text-[13px] text-ink-muted">
        <span>Powered by <Link href="/" className="font-medium text-ink-soft hover:underline">{PRODUCT_NAME}</Link></span>
        <span className="flex gap-3.5"><Link href="/privacy" className="hover:underline">Privacy</Link><Link href="/terms" className="hover:underline">Terms</Link></span>
      </footer>
    </main>
  );
}

function Chevron() {
  return <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 flex-none text-ink-muted transition-transform group-open:rotate-180"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
