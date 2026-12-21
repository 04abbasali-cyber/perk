import { cardPassLink, cardQrValue } from "@/lib/security/card-tokens";
import { askLabel, canRedeem, redeemAsk, welcomeWaiting } from "@/lib/domain/identity";
import { PKPass } from "passkit-generator";
import type { Card, Shop } from "@/lib/db/schema";
import { getEnv, pemFromEnv } from "@/lib/env";
import type { PassArtifact, WalletProvider } from "./types";
import { defaultAsset, shopLogoSet } from "./assets";
import { renderCardArtPng } from "./strip-image";
import { readableOn } from "@/lib/color";
import { pushToCard } from "./apns";
import { describeTiers, rewardTiers, statusLine, summarizeRewards } from "@/lib/domain/tiers";
import { nearbyLocation, nearbyText } from "./nearby";

export function hexToRgb(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return "rgb(31,31,31)";
  return `rgb(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)})`;
}

export type PassJsonOptions = { appUrl: string; passTypeId: string; teamId: string };

/** Pure pass.json builder — the part worth unit-testing. */
export function buildPassJson(shop: Shop, card: Card, { appUrl, passTypeId, teamId }: PassJsonOptions) {
  const near = nearbyLocation(shop);
  const waiting = welcomeWaiting(card);
  // Text in a colour that reads on the card: light cards get dark text.
  const fg = hexToRgb(readableOn(shop.brandColor));
  return {
    formatVersion: 1,
    passTypeIdentifier: passTypeId,
    teamIdentifier: teamId,
    serialNumber: card.id,
    organizationName: shop.name,
    description: `${shop.name} loyalty card`,
    logoText: shop.name,
    foregroundColor: fg,
    backgroundColor: hexToRgb(shop.brandColor),
    labelColor: fg,
    webServiceURL: `${appUrl}/api/wallet/apple`,
    authenticationToken: card.appleAuthToken,
    sharingProhibited: true,
    // A duplicate folded into the phone's main card: Wallet greys it out.
    ...(card.mergedIntoId ? { voided: true } : {}),
    barcodes: [{ format: "PKBarcodeFormatQR", message: cardQrValue(card), messageEncoding: "iso-8859-1", altText: card.shortCode }],
    // Only when the owner turned nearby reminders on. iOS decides when to surface it.
    ...(near ? { locations: [{ ...near, relevantText: nearbyText(shop, card) }] } : {}),
    storeCard: {
      // The strip image is the stamp grid; header carries the count so nothing overlays the strip.
      headerFields: [{ key: "stamps", label: "STAMPS", value: `${card.stamps}/${shop.stampsRequired}` }],
      primaryFields: [],
      secondaryFields: [
        ...(card.firstName ? [{ key: "name", label: "MEMBER", value: card.firstName }] : []),
        { key: "reward", label: "REWARD", value: shop.rewardText },
      ],
      auxiliaryFields: card.pendingRewards.length > 0 ? [{ key: "ready", label: "READY TO REDEEM", value: summarizeRewards(card.pendingRewards) }] : [],
      backFields: [
        // First in Pass Details: tapping a lock-screen nudge opens Wallet, not a link, so the link has to be the first thing they see.
        ...(waiting && !card.mergedIntoId
          ? [{ key: "bonus", label: `${waiting.n} free ${waiting.n === 1 ? "stamp" : "stamps"} waiting`, value: `${askLabel(waiting.ask)} to collect ${waiting.n === 1 ? "it" : "them"}: ${cardPassLink(appUrl, shop.slug, card)}` }]
          : card.pendingRewards.length > 0 && !canRedeem(card) && !card.mergedIntoId
            ? [{ key: "bonus", label: "Unlock your reward", value: `${redeemAsk(card)} to redeem it: ${cardPassLink(appUrl, shop.slug, card)}` }]
            : []),
        // Changes on every stamp, reward and redemption; changeMessage makes iOS show it on the lock screen.
        { key: "latest", label: "Latest", value: card.mergedIntoId ? `Merged into your other ${shop.name} card. You can delete this one.` : latestLine(shop, card), changeMessage: "%@" },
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
  const logos = await shopLogoSet(shop.logoUrl);
  return {
    "icon.png": defaultAsset("icon.png"),
    "icon@2x.png": defaultAsset("icon@2x.png"),
    "icon@3x.png": defaultAsset("icon@3x.png"),
    ...logos,
    "strip.png": await renderCardArtPng(shop, card.stamps, { scale: 1 }),
    "strip@2x.png": await renderCardArtPng(shop, card.stamps, { scale: 2 }),
    "strip@3x.png": await renderCardArtPng(shop, card.stamps, { scale: 3 }),
  };
}

export async function buildApplePass(shop: Shop, card: Card): Promise<Buffer> {
  const env = getEnv();
  const json = buildPassJson(shop, card, { appUrl: env.NEXT_PUBLIC_APP_URL, passTypeId: env.APPLE_PASS_TYPE_ID, teamId: env.APPLE_TEAM_ID ?? "TEAMID" });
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
