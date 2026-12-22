import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { resolveCard } from "@/lib/db/queries/cards";
import { stampCard } from "@/lib/domain/cards";
import { CooldownActive, isDomainError } from "@/lib/domain/errors";
import { verifyShopScan } from "@/lib/security/hmac";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { readCardCookie } from "@/lib/cookies/card-cookie";
import { scheduleWalletUpdate } from "@/lib/wallet";
import { StampCard } from "@/components/stamp-card";
import { CardSheet, SHEET_TEXT, SHEET_TITLE } from "../shop-header";
import { buttonClass } from "@/components/ui/button";
import { rewardTiers, statusLine } from "@/lib/domain/tiers";

export const metadata = { title: "Stamp", robots: { index: false } };

export default async function ScanPage({ params, searchParams }: PageProps<"/[slug]/scan">) {
  const { slug } = await params;
  const sp = await searchParams;
  const shop = await getShopBySlug(db, slug);
  if (!shop) notFound();
  const pub = publicShop(shop);
  const token = typeof sp.t === "string" ? sp.t : "";

  if (!verifyShopScan(shop, token)) {
    return <CardSheet shop={pub}><Notice title="This QR code has expired" body={shop.counterQr === "screen" ? "Scan the code on the counter screen again. It changes every 30 seconds." : "Ask the barista for the current one."} /></CardSheet>;
  }
  if (shop.stampMode !== "customer") {
    return (
      <CardSheet shop={pub}>
        <Notice title="Ask the barista to stamp your card" body={`${shop.name} stamps cards at the counter. Just show your pass.`}>
          <Link href={`/${slug}`} className={buttonClass("ink", "lg", "w-full")}>Open my card</Link>
        </Notice>
      </CardSheet>
    );
  }

  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  const rl = await checkRateLimit(db, `scan:${ip}`, 20, 60 * 60_000);
  if (!rl.allowed) return <CardSheet shop={pub}><Notice title="Too many scans" body="Please try again a little later." /></CardSheet>;

  // Only the signed cookie says whose card this is (sign-up sets it before redirecting here).
  const cardId = await readCardCookie(shop.id);
  const card = cardId ? await resolveCard(db, shop.id, cardId) : null;

  if (!card) {
    return (
      <CardSheet shop={pub}>
        <Notice title="Get your card first" body="It takes one tap, then this QR stamps it every visit.">
          <Link href={`/${slug}?then=scan&t=${encodeURIComponent(token)}`} className={buttonClass("ink", "lg", "w-full")}>Get my card</Link>
        </Notice>
      </CardSheet>
    );
  }

  type Outcome = { kind: "ok"; stamps: number; pendingRewards: string[]; earned: string | null } | { kind: "cooldown"; retryAt: Date } | { kind: "error"; message: string };
  let outcome: Outcome;
  try {
    const r = await stampCard(db, shop.id, card.id, { source: "customer_scan" });
    scheduleWalletUpdate(shop, r.card);
    outcome = { kind: "ok", stamps: r.card.stamps, pendingRewards: r.card.pendingRewards, earned: r.rewardsEarned?.[0] ?? null };
  } catch (e) {
    if (e instanceof CooldownActive) outcome = { kind: "cooldown", retryAt: e.retryAt };
    else if (isDomainError(e)) outcome = { kind: "error", message: e.message };
    else throw e;
  }

  if (outcome.kind === "cooldown") {
    // Minutes, not a clock time: the server doesn't know the café's time zone.
    // eslint-disable-next-line react-hooks/purity
    const mins = Math.max(1, Math.ceil((outcome.retryAt.getTime() - Date.now()) / 60_000));
    return (
      <CardSheet shop={pub}>
        <Notice title="Already stamped" body={`Your card was stamped recently. You can stamp it again in ${mins} ${mins === 1 ? "minute" : "minutes"}.`}>
          <Link href={`/${slug}/card/${card.id}`} className={buttonClass("ink", "lg", "w-full")}>Open my card</Link>
        </Notice>
      </CardSheet>
    );
  }
  if (outcome.kind === "error") return <CardSheet shop={pub}><Notice title="Something went wrong" body={outcome.message} /></CardSheet>;

  const { stamps, pendingRewards, earned } = outcome;
  return (
    <main className="mx-auto flex w-full max-w-[430px] flex-1 flex-col px-5 pb-8 pt-10">
      <h1 className="text-[clamp(2.6rem,13vw,3.4rem)] leading-none">{earned ? "That\u2019s the reward" : "Stamped"}</h1>
      <p className="mt-3 text-[17px] leading-[1.45] text-ink-soft" role="status">
        {earned ? <><span className="font-medium text-ink">{earned}</span> is ready. Show your card at the counter.</> : statusLine(stamps, pendingRewards, rewardTiers(shop))}
      </p>
      <StampCard shop={pub} stamps={stamps} pending={pendingRewards} justStamped={stamps > 0 ? stamps - 1 : null} className="mt-7" />
      <Link href={`/${slug}/card/${card.id}`} className={buttonClass("ink", "lg", "mt-7 w-full")}>Open my card</Link>
    </main>
  );
}

function Notice({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <>
      <h1 className={SHEET_TITLE}>{title}</h1>
      <p className={SHEET_TEXT}>{body}</p>
      {children && <div className="mt-5">{children}</div>}
    </>
  );
}
