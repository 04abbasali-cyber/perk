import { cardPassLink, cardQrValue } from "@/lib/security/card-tokens";
import { askLabel, canRedeem, redeemAsk, welcomeWaiting } from "@/lib/domain/identity";
import { PKPass } from "passkit-generator";
import type { Card, Offer, Shop } from "@/lib/db/schema";
import { getEnv, pemFromEnv } from "@/lib/env";
import type { PassArtifact, WalletProvider } from "./types";
import { appleIconSet, appleLogoSet, logoIsWordmark } from "./assets";
import { renderCardArtPng } from "./strip-image";
import { mutedOn, readableOn } from "@/lib/color";
import { pushToCard } from "./apns";
import { describeTiers, nextReward, rewardTiers, stampsLabel, statusLine, summarizeRewards } from "@/lib/domain/tiers";
import { nearbyLocation, nearbyText } from "./nearby";
import { db } from "@/lib/db/client";
import { liveOffer } from "@/lib/domain/offers";
import { offerLine } from "@/lib/domain/offer-text";

export function hexToRgb(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "rgb(31,31,31)";
  return `rgb(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)})`;
}

export type PassJsonOptions = {
  appUrl: string; passTypeId: string; teamId: string;
  /** The logo image already spells the café's name out, so don't print it again beside it. */
  wordmark?: boolean;
  /** The offer this card can use now (see liveOffer). */
  offer?: Pick<Offer, "text" | "endsOn"> | null;
};

/** Pure pass.json builder — the part worth unit-testing. */
export function buildPassJson(shop: Shop, card: Card, { appUrl, passTypeId, teamId, wordmark = false, offer = null }: PassJsonOptions) {
  const near = nearbyLocation(shop);
  const waiting = welcomeWaiting(card);
  // Text in a colour that reads on the card: light cards get dark text.
  const fg = hexToRgb(readableOn(shop.brandColor));
  const ready = card.pendingRewards.length > 0;
  const next = nextReward(card.stamps, shop);
  const count = `${card.stamps}/${shop.stampsRequired}`;
  return {
    formatVersion: 1,
    passTypeIdentifier: passTypeId,
    teamIdentifier: teamId,
    serialNumber: card.id,
    organizationName: shop.name,
    description: `${shop.name} loyalty card`,
    ...(wordmark ? {} : { logoText: shop.name }),
    foregroundColor: fg,
    backgroundColor: hexToRgb(shop.brandColor),
    // Labels sit back a little so the values carry the card.
    labelColor: hexToRgb(mutedOn(shop.brandColor)),
    webServiceURL: `${appUrl}/api/wallet/apple`,
    authenticationToken: card.appleAuthToken,
    sharingProhibited: true,
    // A duplicate folded into the phone's main card: Wallet greys it out.
    ...(card.mergedIntoId ? { voided: true } : {}),
    barcodes: [{ format: "PKBarcodeFormatQR", message: cardQrValue(card), messageEncoding: "iso-8859-1", altText: card.shortCode }],
    // Only when the owner turned nearby reminders on. iOS decides when to surface it.
    ...(near ? { locations: [{ ...near, relevantText: nearbyText(shop, card) }] } : {}),
    storeCard: {
      // The strip image is the stamp grid. In a stack of passes only the logo and header show, so the header
      // carries the one thing worth knowing: the count, or that a reward is waiting.
      headerFields: [ready ? { key: "stamps", label: "REWARD", value: "Ready" } : { key: "stamps", label: "STAMPS", value: count }],
      primaryFields: [],
      secondaryFields: ready
        ? [{ key: "ready", label: "READY TO REDEEM", value: summarizeRewards(card.pendingRewards) }]
        : [{ key: "reward", label: rewardTiers(shop).length > 1 ? "NEXT REWARD" : "REWARD", value: next.reward }],
      // iOS sets secondary and auxiliary fields on one row; this one belongs at the right-hand edge.
      auxiliaryFields: [ready ? { key: "count", label: "STAMPS", value: count, textAlignment: "PKTextAlignmentRight" } : { key: "togo", label: "TO GO", value: stampsLabel(next.left), textAlignment: "PKTextAlignmentRight" }],
      backFields: [
        // First in Pass Details: tapping a lock-screen nudge opens Wallet, not a link, so the link has to be the first thing they see.
        ...(waiting && !card.mergedIntoId
          ? [{ key: "bonus", label: `${waiting.n} free ${waiting.n === 1 ? "stamp" : "stamps"} waiting`, value: `${askLabel(waiting.ask)} to collect ${waiting.n === 1 ? "it" : "them"}: ${cardPassLink(appUrl, shop.slug, card)}` }]
          : card.pendingRewards.length > 0 && !canRedeem(card) && !card.mergedIntoId
            ? [{ key: "bonus", label: "Unlock your reward", value: `${redeemAsk(card)} to redeem it: ${cardPassLink(appUrl, shop.slug, card)}` }]
            : []),
        // Changes on every stamp, reward and redemption; changeMessage makes iOS show it on the lock screen.
        { key: "latest", label: "Latest", value: card.mergedIntoId ? `Merged into your other ${shop.name} card. You can delete this one.` : latestLine(shop, card), changeMessage: "%@" },
        // Only on cards whose owner turned offers on. It's there with no offer too: iOS alerts when a field changes,
        // not when one appears. Going back to "none" carries no changeMessage, so an offer ends silently.
        ...(card.offersOptIn && !card.mergedIntoId
          ? [
              offer ? { key: "offer", label: "Offer", value: offerLine(offer), changeMessage: "%@" } : { key: "offer", label: "Offer", value: "No offer right now." },
              { key: "offersOff", label: "Turn offers off", value: `${cardPassLink(appUrl, shop.slug, card)}#offers` },
            ]
          : []),
        ...(card.firstName ? [{ key: "name", label: "Member", value: card.firstName }] : []),
        { key: "shop", label: "Shop", value: shop.name },
        { key: "code", label: "Card code", value: card.shortCode },
        { key: "link", label: "Open my card", value: cardPassLink(appUrl, shop.slug, card) },
        { key: "how", label: "How it works", value: `${describeTiers(shop)}. Show this pass at the counter.` },
        { key: "terms", label: "Terms", value: `By adding this card you agree to the terms (${appUrl}/terms) and privacy policy (${appUrl}/privacy).` },
      ],
    },
  };
}

/**
 * The Latest field. iOS shows it on the lock screen whenever it changes, so the sign-up nudge rides on two
 * moments only: once right after the pass lands in Wallet, and whenever a reward is ready but can't be
 * redeemed yet. Ordinary stamps show plain progress.
 */
export function latestLine(shop: Pick<Shop, "stampsRequired" | "rewardText" | "rewardTiers">, card: Pick<Card, "stamps" | "pendingRewards" | "pendingWelcomeStamps" | "pendingPhoneStamps" | "phone" | "email" | "emailConfirmedAt" | "welcomeNudgedAt" | "lastStampedAt">): string {
  if (card.pendingRewards.length > 0 && !canRedeem(card)) {
    const reward = card.pendingRewards[card.pendingRewards.length - 1];
    return `${reward} is ready. ${redeemAsk(card)} to redeem it.`;
  }
  const waiting = welcomeWaiting(card);
  const noStampSinceNudge = card.welcomeNudgedAt && (!card.lastStampedAt || card.lastStampedAt <= card.welcomeNudgedAt);
  if (waiting && noStampSinceNudge) return `${waiting.n} free ${waiting.n === 1 ? "stamp" : "stamps"} waiting. ${askLabel(waiting.ask)} to collect ${waiting.n === 1 ? "it" : "them"}.`;
  return statusLine(card.stamps, card.pendingRewards, rewardTiers(shop));
}

export function isAppleConfigured(): boolean {
  const e = getEnv();
  return Boolean(e.APPLE_TEAM_ID && e.APPLE_PASS_CERT_PEM && e.APPLE_PASS_KEY_PEM && e.APPLE_WWDR_PEM);
}

async function passFiles(shop: Shop, card: Card): Promise<Record<string, Buffer>> {
  const [icons, logos, strip1, strip2, strip3] = await Promise.all([
    appleIconSet(shop),
    appleLogoSet(shop),
    ...[1, 2, 3].map((scale) => renderCardArtPng(shop, card.stamps, { scale })),
  ] as const);
  return { ...icons, ...logos, "strip.png": strip1, "strip@2x.png": strip2, "strip@3x.png": strip3 };
}

export async function buildApplePass(shop: Shop, card: Card): Promise<Buffer> {
  const env = getEnv();
  const json = buildPassJson(shop, card, { appUrl: env.NEXT_PUBLIC_APP_URL, passTypeId: env.APPLE_PASS_TYPE_ID, teamId: env.APPLE_TEAM_ID ?? "TEAMID", wordmark: await logoIsWordmark(shop.logoUrl), offer: await liveOffer(db, card) });
  if (env.WALLET_DRY_RUN_BOOL || !isAppleConfigured()) {
    // Dry run: return the unsigned pass.json so callers/tests can inspect it.
    return Buffer.from(JSON.stringify(json, null, 2));
  }
  const files = await passFiles(shop, card);
  const pass = new PKPass(
    { "pass.json": Buffer.from(JSON.stringify(json)), ...files },
    {
      wwdr: pemFromEnv(env.APPLE_WWDR_PEM)!,
      signerCert: pemFromEnv(env.APPLE_PASS_CERT_PEM)!,
      signerKey: pemFromEnv(env.APPLE_PASS_KEY_PEM)!,
      signerKeyPassphrase: env.APPLE_PASS_KEY_PASSPHRASE || undefined,
    },
  );
  return pass.getAsBuffer();
}

export const appleWallet: WalletProvider = {
  async createPass(shop, card): Promise<PassArtifact> {
    return { kind: "apple", buffer: await buildApplePass(shop, card), contentType: "application/vnd.apple.pkpass" };
  },
  async updatePass(_shop, card) {
    await pushToCard(card.id);
  },
};
