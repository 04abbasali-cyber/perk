import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { getCard } from "@/lib/db/queries/cards";
import { holdsCard } from "@/lib/cookies/card-cookie";
import { cardQrValue } from "@/lib/security/card-tokens";
import { maskEmail } from "@/lib/validation/join";
import { detectPlatform } from "@/lib/ua";
import { StampGrid } from "@/components/stamp-grid";
import { Qr } from "@/components/qr";
import { WalletLinks } from "@/components/wallet-buttons";
import { walletRegistrations } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { ShopHeader } from "../../shop-header";
import { AutoAddToWallet, BackupForm, DemoStamper, FinishCardForm, OpenByText, PhoneForm, SendOpenLink } from "./client";
import { canRedeem, welcomeWaiting } from "@/lib/domain/identity";
import { smsEnabled } from "@/lib/sms/verify";
import { formatPhone, maskPhone } from "@/lib/validation/phone";
import { consentWording } from "@/lib/domain/consent";
import { RewardTiersList, pendingRewardsLabel } from "@/components/reward-tiers";
import { bonusStampPositions } from "@/lib/domain/tiers";
import { DEMO_SHOP_SLUG, PRODUCT_NAME } from "@/lib/site";
import { googleSignInEnabled } from "@/lib/auth/providers";
import { googlePassSaved } from "@/lib/wallet/google";
import { GoogleLink, OrDivider } from "@/components/google-button";

export async function generateMetadata({ params }: PageProps<"/[slug]/card/[cardId]">) {
  const { slug, cardId } = await params;
  return { manifest: `/${slug}/card/${cardId}/manifest.webmanifest`, robots: { index: false, follow: false } };
}

export default async function WebCardPage({ params, searchParams }: PageProps<"/[slug]/card/[cardId]">) {
  const { slug, cardId } = await params;
  const sp = await searchParams;
  const shop = await getShopBySlug(db, slug);
  if (!shop) notFound();
  const card = await getCard(db, shop.id, cardId);
  if (!card) notFound();
  if (card.mergedIntoId) redirect(`/${slug}/card/${card.id}/follow`);
  const pub = publicShop(shop);
  const platform = detectPlatform((await headers()).get("user-agent"));
  // Opened from the pass (any browser): the key on the link lets the follow route hand over the card.
  if (!(await holdsCard(shop.id, card.id)) && typeof sp.k === "string") redirect(`/${slug}/card/${card.id}/follow?k=${encodeURIComponent(sp.k)}`);
  const google = googleSignInEnabled();
  const gHref = (intent: "finish" | "open") => `/${slug}/google?do=${intent}&card=${card.id}`;
  const gerr = typeof sp.gerr === "string" ? sp.gerr : undefined;
  if (!(await holdsCard(shop.id, card.id))) return <LockedCard slug={slug} shop={pub} cardId={card.id} email={card.email} phone={smsEnabled() ? card.phone : null} googleHref={google && card.email ? gHref("open") : undefined} gerr={gerr} />;
  const demo = !!DEMO_SHOP_SLUG && slug === DEMO_SHOP_SLUG;
  // Welcome stamps come in two shares: one for a texted-and-confirmed number (asked first), one for a confirmed email.
  const phones = smsEnabled() && !demo;
  const askPhone = phones && !card.phone;
  const phoneGift = askPhone ? card.pendingPhoneStamps : 0;
  const gift = card.pendingWelcomeStamps;
  // A reward is waiting but can't be redeemed until a number (or email) is confirmed.
  const lockedReward = card.pendingRewards.length > 0 && !canRedeem(card) ? card.pendingRewards[card.pendingRewards.length - 1] : null;
  // Back from saving to Google Wallet without the page's own check (e.g. a fresh load): send the welcome nudge now.
  if (card.googleObjectId && !card.welcomeNudgedAt && welcomeWaiting(card)) await googlePassSaved(shop, card).catch((e) => console.error("[google] saved check failed", e));
  const inAppleWallet = (await db.select({ id: walletRegistrations.cardId }).from(walletRegistrations).where(eq(walletRegistrations.cardId, card.id)).limit(1)).length > 0;
  const add = sp.add === "apple" ? `/api/cards/${card.id}/apple-pass` : sp.add === "google" ? `/api/cards/${card.id}/google-save` : null;
  const walletNotice = sp.wallet === "google-unavailable" ? "Google Wallet isn't available for this shop yet. Your web card works the same way." : sp.wallet === "google-error" ? "Couldn't open Google Wallet right now. Your web card still works." : null;

  // Free stamps or a reward still waiting on their details: put the sign-up boxes first, since this is
  // where they land right after tapping Add to Wallet. The landing-page demo café puts its stamp button
  // first; the sign-up can wait at the bottom.
  const unclaimed = !card.email && !card.phone;
  const emailPending = (gift > 0 || (!!lockedReward && !phones)) && !card.emailConfirmedAt;
  const urgent = !demo && (unclaimed || phoneGift > 0 || !!lockedReward || emailPending);
  const notices = (
    <>
      {sp.welcome === "1" && <p className="mt-6 rounded-2xl bg-accent-soft/50 p-4 text-[15px] font-medium" role="status">Email confirmed. Your free stamps are on your card.</p>}
      {sp.welcome === "phone" && <p className="mt-6 rounded-2xl bg-accent-soft/50 p-4 text-[15px] font-medium" role="status">Number confirmed. Your free {card.stamps === 1 ? "stamp is" : "stamps are"} on your card.</p>}
      {sp.welcome === "phone0" && <p className="mt-6 rounded-2xl bg-accent-soft/50 p-4 text-[15px] font-medium" role="status">Number confirmed. Your card is saved to it.</p>}
      {sp.welcome === "back" && <p className="mt-6 rounded-2xl bg-accent-soft/50 p-4 text-[15px] font-medium" role="status">That number already had a card here, so we opened it. Any stamps from the new one moved over.</p>}
      {gerr && GOOGLE_NOTICES[gerr] && <p className={`mt-6 rounded-2xl p-4 text-[15px] ${gerr === "taken" ? "bg-accent-soft/50 font-medium" : "border border-line bg-paper text-ink-soft"}`} role="status">{GOOGLE_NOTICES[gerr]}</p>}
    </>
  );
  const stampsWord = (n: number) => `${n} free ${n === 1 ? "stamp" : "stamps"}`;
  const phoneSection = askPhone && (
    <section className="mt-8 rounded-3xl border border-line bg-paper p-5">
      <p className="font-medium">{lockedReward ? `Add your number to redeem your ${lockedReward}` : phoneGift > 0 ? `Get ${phoneGift === 1 ? "a free stamp" : stampsWord(phoneGift)}: add your number` : "Add your number"}</p>
      <p className="mb-4 mt-1 text-sm text-ink-soft">{lockedReward ? `Rewards need a confirmed number.${phoneGift > 0 ? ` You'll get your ${stampsWord(phoneGift)} too.` : ""}` : `Confirm it with a texted code and ${phoneGift > 0 ? (phoneGift === 1 ? "the stamp goes" : "the stamps go") + " straight onto this card" : "it's saved to this card"}. It also gets your card back if you lose your phone.`}</p>
      <PhoneForm slug={slug} cardId={card.id} cta="Text me a code" />
    </section>
  );
  const emailSection = (
    !card.email ? (
      <section className="mt-8 rounded-3xl border border-line bg-paper p-5">
        <p className="font-medium">{lockedReward && !phones ? `Add your email to redeem your ${lockedReward}` : gift > 0 ? (askPhone ? `Plus ${gift === 1 ? "one more free stamp" : `${gift} more free stamps`} for your email` : card.phone ? `${gift === 1 ? "One more free stamp" : `${gift} more free stamps`}: add your email` : `Get your ${stampsWord(gift)}`) : "Back up this card"}</p>
        <p className="mb-4 mt-1 text-sm text-ink-soft">{lockedReward && !phones ? `Rewards need a confirmed email.${gift > 0 ? ` You'll get your ${stampsWord(gift)} too.` : ""}` : gift > 0 ? `Add your name and email, then tap the link we send you. ${gift === 1 ? "The stamp goes" : "The stamps go"} straight onto this card.` : "Add your email so you can get your card back if you lose your phone."}</p>
        {google && (
          <div className="mb-5 space-y-4">
            <GoogleLink href={gHref("finish")} label={lockedReward && !phones ? "Continue with Google" : gift > 0 ? `Get my ${gift === 1 ? "free stamp" : stampsWord(gift)} with Google` : "Continue with Google"} />
            <OrDivider />
          </div>
        )}
        <FinishCardForm slug={slug} cardId={card.id} marketingLabel={consentWording("marketing", shop.name)} gift={gift} />
      </section>
    ) : emailPending ? (
      <section className="mt-8 rounded-3xl border border-line bg-paper p-5">
        <p className="font-medium">{lockedReward ? `Confirm your email to redeem your ${lockedReward}` : `Your ${gift} free ${gift === 1 ? "stamp is" : "stamps are"} waiting`}</p>
        <p className="mb-4 mt-1 text-sm text-ink-soft">{google ? "Tap the link we emailed you on this phone, or confirm with Google if that's a Google address." : `Tap the link we emailed you, on this phone, to ${lockedReward ? "unlock it" : "collect them"}.`}</p>
        {google && <div className="mb-3"><GoogleLink href={gHref("open")} label="Confirm with Google" /></div>}
        <SendOpenLink slug={slug} cardId={card.id} maskedEmail={maskEmail(card.email)} />
      </section>
    ) : (
      <section className="mt-8 rounded-3xl border border-line bg-paper p-5">
        <div className="flex items-center justify-between">
          <p className="font-medium">Back up this card</p>
          <Badge tone="ok">Saved</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-soft">{`We'll send the link to ${card.email} again if you need it.`}{card.phone ? ` Your number ${formatPhone(card.phone)} works too.` : ""}</p>
        <div className="mt-3"><BackupForm slug={slug} cardId={card.id} defaultEmail={card.email} /></div>
      </section>
    )
  );

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
      {add && !(sp.add === "apple" && inAppleWallet) && <AutoAddToWallet href={add} slug={slug} cardId={card.id} />}
      <ShopHeader shop={pub} subtitle="Your stamp card" />
      {urgent && notices}
      {urgent && phoneSection}
      {urgent && emailSection}
      {demo && <DemoStamper slug={slug} cardId={card.id} stamps={card.stamps} total={shop.stampsRequired} reward={card.pendingRewards[0] ?? null} inWallet={inAppleWallet || !!card.googleObjectId} />}

      <section className="mt-6 rounded-3xl p-6 text-white shadow-xl" style={{ background: shop.brandColor }}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm opacity-90">Stamps</p>
            <p className="text-3xl font-semibold leading-none">{card.stamps} <span className="text-lg opacity-80">/ {shop.stampsRequired}</span></p>
          </div>
          {card.pendingRewards.length > 0 && (
            <span className="rounded-full bg-white px-3 py-1 text-right text-sm font-semibold" style={{ color: shop.brandColor }}>
              Ready: {pendingRewardsLabel(card.pendingRewards)} 🎉
            </span>
          )}
        </div>
        <div className="mt-5 rounded-2xl bg-white p-4 text-ink">
          <StampGrid stamps={card.stamps} total={shop.stampsRequired} color={shop.brandColor} style={shop.stampStyle} imageUrl={shop.stampImageUrl} milestones={bonusStampPositions(shop)} />
          <RewardTiersList shop={shop} className="mt-3" />
        </div>
      </section>

      <section className="mt-6 flex flex-col items-center rounded-3xl border border-line bg-paper p-6 text-center">
        <p className="text-sm text-ink-soft">Show this at the counter</p>
        <div className="mt-3"><Qr value={cardQrValue(card)} size={180} label="Your card QR code" /></div>
        <p className="mt-3 font-mono text-lg tracking-[0.2em]" data-testid="short-code">{card.shortCode.slice(0, 4)}-{card.shortCode.slice(4)}</p>
        <p className="text-xs text-ink-muted">Card code, if the scanner isn&rsquo;t handy</p>
      </section>

      {walletNotice && <p className="mt-4 text-sm text-ink-soft">{walletNotice}</p>}

      <section className="mt-6 space-y-3">
        <p className="text-sm font-medium text-ink-soft">{inAppleWallet ? "Your wallet" : "Keep it in your wallet"}</p>
        <WalletLinks platform={platform} cardId={card.id} inAppleWallet={inAppleWallet} />
      </section>


      {!urgent && notices}
      {/* Demo visitors are trying the product, not joining a café: no sign-up boxes, no emails or texts sent. */}
      {!urgent && !demo && phoneSection}
      {!urgent && !demo && emailSection}

      <footer className="mt-auto pt-10 text-center text-xs text-ink-muted">
        <Link href={`/${slug}`} className="underline">{shop.name}</Link> · Powered by <Link href="/" className="underline">{PRODUCT_NAME}</Link> · <Link href="/privacy" className="underline">Privacy</Link>
      </footer>
    </main>
  );
}

/**
 * A card opens only in the browser that got it (signed cookie). Anyone else, including someone the
 * link was forwarded to, sees this: no QR, no stamps, no wallet download.
 */
const GOOGLE_NOTICES: Record<string, string> = {
  taken: "That Google account already had a card here, so we opened it for you.",
  mismatch: "That Google account isn\u2019t the one saved on this card. Try another account, or use the email link.",
  failed: "Google sign-in didn\u2019t work. Try again, or use your email.",
  cancelled: "Google sign-in was cancelled.",
  lost: "Open this card on the phone that has it, then try again.",
};

function LockedCard({ slug, shop, cardId, email, phone, googleHref, gerr }: { slug: string; shop: ReturnType<typeof publicShop>; cardId: string; email: string | null; phone: string | null; googleHref?: string; gerr?: string }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
      <ShopHeader shop={shop} subtitle="Stamp card" />
      <section className="mt-8 rounded-3xl border border-line bg-paper p-6">
        <h1 className="text-[20px] font-semibold tracking-[-0.01em]">This card lives on another phone</h1>
        {phone && (
          <>
            <p className="mt-2 text-[15px] leading-[1.55] text-ink-soft">To keep stamps with their owner, a card opens only on the phone that got it. If it&rsquo;s yours, we&rsquo;ll text you a code that moves it here, stamps and all.</p>
            <div className="mt-5"><OpenByText slug={slug} cardId={cardId} maskedPhone={maskPhone(phone)} /></div>
            {email && <div className="mt-4"><OrDivider /></div>}
          </>
        )}
        {email ? (
          <>
            {!phone && <p className="mt-2 text-[15px] leading-[1.55] text-ink-soft">To keep stamps with their owner, a card opens only on the phone that got it. If it&rsquo;s yours, we&rsquo;ll email you a link that moves it here, stamps and all.</p>}
            {gerr && GOOGLE_NOTICES[gerr] && <p className="mt-4 text-sm text-danger" role="alert">{GOOGLE_NOTICES[gerr]}</p>}
            {googleHref && (
              <div className="mt-5 space-y-4">
                <GoogleLink href={googleHref} label="Open with Google" />
                <OrDivider />
              </div>
            )}
            <div className={googleHref ? "" : "mt-5"}><SendOpenLink slug={slug} cardId={cardId} maskedEmail={maskEmail(email)} /></div>
          </>
        ) : phone ? null : (
          <p className="mt-2 text-[15px] leading-[1.55] text-ink-soft">To keep stamps with their owner, a card opens only on the phone that got it. This one has no number or email saved, so open it on that phone, or ask at the counter: staff can find your card by name.</p>
        )}
      </section>
      <p className="mt-6 text-center text-sm text-ink-muted"><Link href={`/${slug}`} className="underline">{shop.name}</Link></p>
    </main>
  );
}
