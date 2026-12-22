import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { getCard } from "@/lib/db/queries/cards";
import { holdsCard } from "@/lib/cookies/card-cookie";
import { cardQrValue } from "@/lib/security/card-tokens";
import { readableOn } from "@/lib/color";
import { maskEmail } from "@/lib/validation/join";
import { detectPlatform } from "@/lib/ua";
import { CodePlate } from "@/components/stamp-card";
import { LiveStampCard } from "@/components/live-stamp-card";
import { Qr } from "@/components/qr";
import { WalletLinks } from "@/components/wallet-buttons";
import { walletRegistrations } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { Badge } from "@/components/ui/badge";
import { CardSheet, SHEET_TEXT, SHEET_TITLE } from "../../shop-header";
import { ClaimRow } from "./claim-row";
import { AutoAddToWallet, BackupForm, ClaimDetails, DemoStamper, FinishCardForm, OffersSwitch, OpenByText, PhoneForm, SendOpenLink } from "./client";
import { canRedeem, welcomeWaiting } from "@/lib/domain/identity";
import { liveOffer } from "@/lib/domain/offers";
import { offerDay } from "@/lib/domain/offer-text";
import { smsEnabled } from "@/lib/sms/verify";
import { formatPhone, maskPhone } from "@/lib/validation/phone";
import { consentWording } from "@/lib/domain/consent";
import { RewardTiersList } from "@/components/reward-tiers";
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
  const welcome = typeof sp.welcome === "string" ? WELCOME_NOTICES[sp.welcome]?.(card.stamps) : undefined;
  const googleNotice = gerr ? GOOGLE_NOTICES[gerr] : undefined;
  const notices = (welcome || googleNotice) && (
    <div className="mt-5 space-y-2.5">
      {welcome && <p className="flex items-start gap-2.5 rounded-2xl bg-accent-soft px-4 py-3.5 text-[15px] font-medium leading-[1.45]" role="status"><Tick /> {welcome}</p>}
      {googleNotice && <p className={`rounded-2xl px-4 py-3.5 text-[15px] leading-[1.45] ${gerr === "taken" ? "bg-accent-soft font-medium" : "border border-line bg-paper text-ink-soft"}`} role="status">{googleNotice}</p>}
    </div>
  );

  const offer = demo ? null : await liveOffer(db, card);
  // One list for everything still to claim: the number first and open, the email one tap below it.
  const stampsWord = (n: number) => `${n} free ${n === 1 ? "stamp" : "stamps"}`;
  const needsEmail = !card.email || emailPending;
  const toClaim = phoneGift + (needsEmail ? gift : 0);
  const claimTitle = lockedReward ? `Unlock your reward: ${lockedReward}` : toClaim === 1 ? (card.phone || card.email ? "One more free stamp" : "Claim your free stamp") : toClaim > 1 ? `Claim your ${stampsWord(toClaim)}` : "Keep this card safe";
  const claimText = lockedReward
    ? `It's yours once your ${phones ? "number" : "email"} is confirmed.${toClaim > 0 ? ` You'll get ${stampsWord(toClaim)} too.` : ""}`
    : toClaim > 0 ? `${toClaim === 1 ? "It goes" : "They go"} straight onto this card. It's also how you get the card back if you lose your phone.` : "Lose your phone and you can still get your stamps back.";
  const claim = (askPhone || needsEmail) && (
    <section className="mt-5 overflow-hidden rounded-[24px] border border-line bg-paper shadow-[0_24px_40px_-28px_rgba(24,41,31,0.45)]" aria-labelledby="claim-title">
      <div className="px-5 pb-5 pt-5">
        <h2 id="claim-title" className="text-[25px] leading-[1.12] [text-wrap:balance]">{claimTitle}</h2>
        <p className="mt-1.5 text-[15px] leading-[1.5] text-ink-soft">{claimText}</p>
      </div>
      <ClaimDetails initialName={card.firstName ?? ""}>
      {askPhone && (
        <ClaimRow title="Your number" gift={phoneGift} open>
          <PhoneForm slug={slug} cardId={card.id} cta="Text me a code" />
        </ClaimRow>
      )}
      {phones && card.phone && <ClaimRow title="Your number" done note={formatPhone(card.phone)} />}
      {!card.email ? (
        <ClaimRow title="Your email" gift={gift} open={!askPhone}>
          {google && (
            <div className="mb-5 space-y-4">
              <GoogleLink href={gHref("finish")} />
              <OrDivider />
            </div>
          )}
          <FinishCardForm slug={slug} cardId={card.id} marketingLabel={consentWording("marketing", shop.name)} gift={gift} />
        </ClaimRow>
      ) : emailPending ? (
        <ClaimRow title="Confirm your email" gift={gift} open={!askPhone}>
          <p className="mb-4 text-[15px] leading-[1.5] text-ink-soft">{google ? "Tap the link we emailed you on this phone, or confirm with Google if that's a Google address." : "Tap the link we emailed you, on this phone."}</p>
          {google && <div className="mb-3"><GoogleLink href={gHref("open")} label="Confirm with Google" /></div>}
          <SendOpenLink slug={slug} cardId={card.id} maskedEmail={maskEmail(card.email)} quiet={google} />
        </ClaimRow>
      ) : null}
      </ClaimDetails>
    </section>
  );
  const backup = card.email && !emailPending && (
    <section className="mt-6 rounded-[24px] border border-line bg-paper p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[20px]">Your card is saved</h2>
        <Badge tone="ok">Saved</Badge>
      </div>
      <p className="mt-1 text-[15px] leading-[1.5] text-ink-soft">{`We'll send the link to ${card.email} again if you need it.`}{card.phone ? ` Your number ${formatPhone(card.phone)} works too.` : ""}</p>
      <div className="mt-3"><BackupForm slug={slug} cardId={card.id} defaultEmail={card.email} /></div>
    </section>
  );
  const code = (size: number) => (
    <CodePlate code={<p className="mt-1 font-mono text-[17px] tracking-[0.18em]" data-testid="short-code">{card.shortCode.slice(0, 4)}-{card.shortCode.slice(4)}</p>}>
      <Qr value={cardQrValue(card)} size={size} label="Your card QR code" className="!p-0" />
    </CodePlate>
  );
  const counterNote = <p className="mt-3 text-center text-[13px] opacity-80">Show this at the counter</p>;

  return (
    <main className="mx-auto flex w-full max-w-[430px] flex-1 flex-col px-5 pb-8 pt-6">
      {add && !(sp.add === "apple" && inAppleWallet) && <AutoAddToWallet href={add} slug={slug} cardId={card.id} />}
      <h1 className="sr-only">Your {shop.name} stamp card</h1>
      {/* With something to claim, the QR moves below the sign-up so both the stamps and the ask fit on one screen. */}
      <LiveStampCard shop={pub} stamps={card.stamps} pending={card.pendingRewards} fresh={sp.welcome === "1" || sp.welcome === "phone"}>
        {!urgent && <div className="px-4 pb-4">{code(156)}{counterNote}</div>}
      </LiveStampCard>
      {notices}
      {offer && (
        <section className="mt-5 rounded-[24px] border border-honey/50 bg-honey/10 px-5 py-4" aria-label="Offer">
          <p className="text-[21px] font-heading leading-[1.2] [text-wrap:balance]">{offer.text}</p>
          <p className="mt-1 text-[14px] text-ink-soft">
            Until {offerDay(offer.endsOn)}.{offer.kind === "double" ? " Every stamp counts twice." : offer.kind === "extra" ? ` Yours once${canRedeem(card) ? "; show your card at the counter." : `, after you add your ${phones ? "number" : "email"}.`}` : ""}
          </p>
        </section>
      )}
      {demo && <DemoStamper slug={slug} cardId={card.id} stamps={card.stamps} total={shop.stampsRequired} reward={card.pendingRewards[0] ?? null} inWallet={inAppleWallet || !!card.googleObjectId} />}
      {urgent && claim}

      {urgent && (
        <section className="mt-5 rounded-[24px] px-5 pb-4 pt-6" style={{ background: shop.brandColor, color: readableOn(shop.brandColor) }}>
          {code(168)}
          {counterNote}
        </section>
      )}

      {walletNotice && <p className="mt-4 text-sm text-ink-soft">{walletNotice}</p>}

      <section className="mt-6 flex flex-col items-center gap-3">
        {!inAppleWallet && <p className="text-[15px] text-ink-soft">Keep it one tap away</p>}
        <WalletLinks platform={platform} cardId={card.id} inAppleWallet={inAppleWallet} />
      </section>

      {/* Demo visitors are trying the product, not joining a café: no sign-up boxes, no emails or texts sent. */}
      {!urgent && !demo && claim}
      {!demo && backup}
      {!demo && (
        <section id="offers" className="mt-6 scroll-mt-6 rounded-[24px] border border-line bg-paper p-5">
          <h2 className="mb-1.5 text-[20px]">Offers</h2>
          <OffersSwitch slug={slug} cardId={card.id} on={card.offersOptIn} label={consentWording("wallet_offers", shop.name)} />
        </section>
      )}
      {shop.rewardTiers.length > 0 && (
        <section className="mt-6 px-1">
          <h2 className="text-[20px]">What you can earn</h2>
          <RewardTiersList shop={shop} className="mt-2" />
        </section>
      )}

      <footer className="mt-auto pt-10 text-center text-[13px] text-ink-muted">
        <Link href={`/${slug}`} className="underline">{shop.name}</Link> · Powered by <Link href="/" className="underline">{PRODUCT_NAME}</Link> · <Link href="/privacy" className="underline">Privacy</Link>
      </footer>
    </main>
  );
}

/** Said once, on arriving from the text or the email that confirmed something. */
const WELCOME_NOTICES: Record<string, (stamps: number) => string> = {
  "1": () => "Email confirmed. Your free stamps are on your card.",
  phone: (stamps) => `Number confirmed. Your free ${stamps === 1 ? "stamp is" : "stamps are"} on your card.`,
  phone0: () => "Number confirmed. Your card is saved to it.",
  back: () => "That number already had a card here, so we opened it. Any stamps from the new one moved over.",
};

function Tick() {
  return <svg aria-hidden viewBox="0 0 20 20" className="mt-px h-5 w-5 flex-none text-ok"><circle cx="10" cy="10" r="10" fill="currentColor" /><path d="M5.8 10.4l2.8 2.8 5.6-6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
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
    <CardSheet shop={shop} footer={<Link href={`/${slug}`} className="underline">{shop.name}</Link>}>
        <h1 className={SHEET_TITLE}>This card lives on another phone</h1>
        {phone && (
          <>
            <p className={SHEET_TEXT}>To keep stamps with their owner, a card opens only on the phone that got it. If it&rsquo;s yours, we&rsquo;ll text you a code that moves it here, stamps and all.</p>
            <div className="mt-5"><OpenByText slug={slug} cardId={cardId} maskedPhone={maskPhone(phone)} /></div>
            {email && <div className="mt-4"><OrDivider /></div>}
          </>
        )}
        {email ? (
          <>
            {!phone && <p className={SHEET_TEXT}>To keep stamps with their owner, a card opens only on the phone that got it. If it&rsquo;s yours, we&rsquo;ll email you a link that moves it here, stamps and all.</p>}
            {gerr && GOOGLE_NOTICES[gerr] && <p className="mt-4 text-sm text-danger" role="alert">{GOOGLE_NOTICES[gerr]}</p>}
            {googleHref && (
              <div className="mt-5 space-y-4">
                <GoogleLink href={googleHref} label="Open with Google" />
                <OrDivider />
              </div>
            )}
            <div className={googleHref ? "" : "mt-5"}><SendOpenLink slug={slug} cardId={cardId} maskedEmail={maskEmail(email)} quiet={!!phone || !!googleHref} /></div>
          </>
        ) : phone ? null : (
          <p className={SHEET_TEXT}>To keep stamps with their owner, a card opens only on the phone that got it. This one has no number or email saved, so open it on that phone, or ask at the counter: staff can find your card by name.</p>
        )}
    </CardSheet>
  );
}
