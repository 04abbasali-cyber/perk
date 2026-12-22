import { cardPassLink, cardQrValue } from "@/lib/security/card-tokens";
import { askLabel, canRedeem, redeemAsk, welcomeWaiting } from "@/lib/domain/identity";
import { JWT } from "google-auth-library";
import { importPKCS8, SignJWT } from "jose";
import { and, eq, isNotNull } from "drizzle-orm";
import { cards, type Card, type Offer, type Shop } from "@/lib/db/schema";
import { getEnv, pemFromEnv } from "@/lib/env";
import { db } from "@/lib/db/client";
import { setGoogleClassId } from "@/lib/db/queries/shops";
import { setGoogleObjectId } from "@/lib/db/queries/cards";
import type { PassArtifact, WalletProvider } from "./types";
import { describeTiers, nextReward, rewardTiers, stampsLabel, summarizeRewards } from "@/lib/domain/tiers";
import { PRODUCT_NAME } from "@/lib/site";
import { nearbyLocation } from "./nearby";
import { markWelcomeNudge } from "@/lib/domain/cards";
import { liveOffer } from "@/lib/domain/offers";
import { offerLine } from "@/lib/domain/offer-text";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

export function isGoogleConfigured(): boolean {
  const e = getEnv();
  return Boolean(e.GOOGLE_WALLET_ISSUER_ID && e.GOOGLE_WALLET_SA_EMAIL && e.GOOGLE_WALLET_SA_KEY_PEM);
}

export function googleClassId(shop: Pick<Shop, "id">, issuerId: string): string {
  return `${issuerId}.${shop.id}`;
}
export function googleObjectId(card: Pick<Card, "id">, issuerId: string): string {
  return `${issuerId}.${card.id}`;
}

/**
 * Bump when the wallet pictures are drawn differently. Google keeps an image for as long as its URL stays the
 * same, so this is what makes saved passes pick up new art.
 */
export const ART_REVISION = 2;
const version = (d: Date | string | null | undefined) => (d ? new Date(d).getTime() : 0);

/** One of the object's text modules, by id, as a slot on the card front. */
const textField = (...ids: string[]) => ({ firstValue: { fields: ids.map((id) => ({ fieldPath: `object.textModulesData['${id}']` })) } });

export function buildLoyaltyClass(shop: Shop, issuerId: string, appUrl: string) {
  return {
    id: googleClassId(shop, issuerId),
    issuerName: PRODUCT_NAME,
    programName: shop.name,
    programLogo: { sourceUri: { uri: `${appUrl}/${shop.slug}/logo?v=${version(shop.updatedAt)}-r${ART_REVISION}` }, contentDescription: { defaultValue: { language: "en", value: `${shop.name} logo` } } },
    hexBackgroundColor: shop.brandColor,
    // Card front: count and distance side by side, then what it's all for. A ready reward takes the reward's place.
    classTemplateInfo: {
      cardTemplateOverride: {
        cardRowTemplateInfos: [
          { twoItems: { startItem: textField("stamps"), endItem: textField("togo") } },
          { oneItem: { item: textField("ready", "reward") } },
        ],
      },
    },
    reviewStatus: "UNDER_REVIEW",
    countryCode: "CA",
    multipleDevicesAndHoldersAllowedStatus: "ONE_USER_ALL_DEVICES",
    // Always sent so turning reminders off clears it on PATCH. Google sets the radius.
    merchantLocations: (() => { const near = nearbyLocation(shop); return near ? [near] : []; })(),
  };
}

export function buildLoyaltyObject(shop: Shop, card: Card, issuerId: string, appUrl: string, offer: Pick<Offer, "text" | "endsOn"> | null = null) {
  const next = nextReward(card.stamps, shop);
  const count = `${card.stamps} / ${shop.stampsRequired}`;
  return {
    id: googleObjectId(card, issuerId),
    classId: googleClassId(shop, issuerId),
    state: "ACTIVE",
    accountId: card.shortCode,
    accountName: card.firstName ?? "Member",
    loyaltyPoints: { label: "Stamps", balance: { string: count } },
    secondaryLoyaltyPoints: { label: "Rewards ready", balance: { int: card.pendingRewards.length } },
    barcode: { type: "QR_CODE", value: cardQrValue(card), alternateText: card.shortCode },
    // The same card art as Apple's strip, laid out taller. Versioned so Google re-fetches when stamps or the design change.
    heroImage: {
      sourceUri: { uri: `${appUrl}/api/cards/${card.id}/art?v=${card.stamps}-${version(shop.updatedAt)}-r${ART_REVISION}` },
      contentDescription: { defaultValue: { language: "en", value: `${card.stamps} of ${shop.stampsRequired} stamps` } },
    },
    textModulesData: [
      ...(emailPrompt(card) ? [{ id: "email", ...emailPrompt(card)! }] : []),
      ...(offer ? [{ id: "offer", header: "Offer", body: offerLine(offer) }] : []),
      ...(card.pendingRewards.length > 0 ? [{ id: "ready", header: "Ready to redeem", body: summarizeRewards(card.pendingRewards) }] : []),
      { id: "stamps", header: "Stamps", body: count },
      { id: "togo", header: "To go", body: stampsLabel(next.left) },
      { id: "reward", header: rewardTiers(shop).length > 1 ? "Next reward" : "Reward", body: next.reward },
      { id: "how", header: "How it works", body: `${describeTiers(shop)}. Show this card at the counter.` },
    ],
    linksModuleData: { uris: [{ id: "card", uri: cardPassLink(appUrl, shop.slug, card), description: emailPrompt(card) ? "Add my details" : "Open my card" }, ...(card.offersOptIn ? [{ id: "offers", uri: `${cardPassLink(appUrl, shop.slug, card)}#offers`, description: "Turn offers off" }] : [])] },
  };
}

type EmailCard = Pick<Card, "email" | "emailConfirmedAt" | "phone" | "pendingWelcomeStamps" | "pendingPhoneStamps" | "pendingRewards">;

/** The pass-details prompt while the card still needs a number or email: a locked reward first, then waiting welcome stamps. */
export function emailPrompt(card: EmailCard): { header: string; body: string } | null {
  if (card.pendingRewards.length > 0 && !canRedeem(card)) {
    return { header: "Unlock your reward", body: `${card.pendingRewards[card.pendingRewards.length - 1]} is ready. ${redeemAsk(card)} to redeem it.` };
  }
  const w = welcomeWaiting(card);
  if (w) return { header: `${w.n} free ${w.n === 1 ? "stamp" : "stamps"} waiting`, body: `${askLabel(w.ask)} to collect ${w.n === 1 ? "it" : "them"}.` };
  return null;
}

/** The one notification a reward that can't be redeemed yet gets. Its id makes it once per reward count. */
export function lockedRewardMessage(card: EmailCard): { id: string; header: string; body: string } | null {
  if (card.pendingRewards.length === 0 || canRedeem(card)) return null;
  const reward = card.pendingRewards[card.pendingRewards.length - 1];
  return { id: `locked-${card.pendingRewards.length}`, header: `${reward} is ready`, body: `${redeemAsk(card)} to redeem it. Tap Add my details below.` };
}

type GoogleMessage = { id: string; header: string; body: string };
type ObjectResponse = { messages?: Array<{ id?: string }> };

/** The notification for an offer. Its id makes it once per offer. Google writes the lock-screen line itself; this shows when they tap it. */
export function offerMessage(shop: Pick<Shop, "name">, offer: Pick<Offer, "id" | "text" | "endsOn">): GoogleMessage {
  return { id: `${OFFER_MESSAGE}${offer.id}`, header: `Offer from ${shop.name}`, body: offerLine(offer) };
}
const OFFER_MESSAGE = "offer-";

/** The pass's messages without offers that ended, were used, or whose owner turned offers off. Null when there are none to drop. */
export function withoutOldOffers<T extends { id?: string }>(messages: T[] | undefined, live: string | null): T[] | null {
  const keep = (messages ?? []).filter((m) => !m.id?.startsWith(OFFER_MESSAGE) || m.id === `${OFFER_MESSAGE}${live}`);
  return keep.length === (messages ?? []).length ? null : keep;
}

/** Adds a notifying message unless one with that id is already on the pass. Google allows about 3 a day. */
async function notifyOnce(objectId: string, have: ObjectResponse | undefined, m: GoogleMessage): Promise<void> {
  if (have?.messages?.some((x) => x.id === m.id)) return;
  await client().request({ url: `${API}/loyaltyObject/${objectId}/addMessage`, method: "POST", data: { message: { ...m, messageType: "TEXT_AND_NOTIFY" } } });
}

/**
 * Google has no "pass was saved" callback we use, so the card page asks: once the object exists, send the
 * one-time "free stamps waiting" notification (guarded by welcomeNudgedAt, shared with Apple). True when saved.
 */
export async function googlePassSaved(shop: Shop, card: Card): Promise<boolean> {
  if (!isGoogleConfigured() || !card.googleObjectId || getEnv().WALLET_DRY_RUN_BOOL) return false;
  let obj: ObjectResponse;
  try {
    obj = (await client().request<ObjectResponse>({ url: `${API}/loyaltyObject/${card.googleObjectId}`, method: "GET" })).data;
  } catch (err) {
    if ((err as { response?: { status?: number } }).response?.status === 404) return false; // link made, never saved
    throw err;
  }
  const w = welcomeWaiting(card);
  if (w && !card.welcomeNudgedAt) {
    const marked = await markWelcomeNudge(db, card.id);
    if (marked) await notifyOnce(card.googleObjectId, obj, { id: "welcome", header: `${w.n} free ${w.n === 1 ? "stamp" : "stamps"} waiting`, body: `${askLabel(w.ask)} to collect ${w.n === 1 ? "it" : "them"}. Tap Add my details below.` });
  }
  return true;
}

/** Signed "Save to Google Wallet" JWT. Includes the class so demo-mode issuers work without a pre-created class. */
export async function buildSaveJwt(object: object, classObj: object | null, saEmail: string, privateKeyPem: string, origins: string[]): Promise<string> {
  const key = await importPKCS8(privateKeyPem, "RS256");
  const payload: Record<string, unknown> = { loyaltyObjects: [object] };
  if (classObj) payload.loyaltyClasses = [classObj];
  return new SignJWT({ typ: "savetowallet", origins, payload })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(saEmail)
    .setAudience("google")
    .setIssuedAt()
    .sign(key);
}

function client(): JWT {
  const e = getEnv();
  return new JWT({ email: e.GOOGLE_WALLET_SA_EMAIL, key: pemFromEnv(e.GOOGLE_WALLET_SA_KEY_PEM), scopes: [SCOPE] });
}

async function ensureClass(shop: Shop): Promise<string> {
  const e = getEnv();
  const issuerId = e.GOOGLE_WALLET_ISSUER_ID!;
  const id = googleClassId(shop, issuerId);
  if (shop.googleClassId === id) return id;
  const body = buildLoyaltyClass(shop, issuerId, e.NEXT_PUBLIC_APP_URL);
  if (!e.WALLET_DRY_RUN_BOOL) {
    const c = client();
    try {
      await c.request({ url: `${API}/loyaltyClass/${id}`, method: "GET" });
    } catch (err) {
      if ((err as { response?: { status?: number } }).response?.status === 404) {
        await c.request({ url: `${API}/loyaltyClass`, method: "POST", data: body });
      } else throw err;
    }
  }
  await setGoogleClassId(db, shop.id, id);
  return id;
}

/** PATCH the class after branding changes. */
export async function updateGoogleClass(shop: Shop): Promise<void> {
  const e = getEnv();
  if (!isGoogleConfigured() || !shop.googleClassId) return;
  const body = buildLoyaltyClass(shop, e.GOOGLE_WALLET_ISSUER_ID!, e.NEXT_PUBLIC_APP_URL);
  if (e.WALLET_DRY_RUN_BOOL) return console.log("[google] dry-run: would PATCH class", shop.googleClassId);
  await client().request({ url: `${API}/loyaltyClass/${shop.googleClassId}`, method: "PATCH", data: body });
}

/**
 * PATCH every saved object in the shop. The class only carries branding; the stamp target and the
 * tier text live on each object, so a program change has to reach them one by one.
 */
export async function updateGoogleObjects(shop: Shop, opts: { /** Only cards that get offers. */ offersOnly?: boolean } = {}, concurrency = 6): Promise<void> {
  if (!isGoogleConfigured()) return;
  const rows = await db.select().from(cards).where(and(eq(cards.shopId, shop.id), isNotNull(cards.googleObjectId), opts.offersOnly ? eq(cards.offersOptIn, true) : undefined));
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const card = rows[next++];
      try {
        await googleWallet.updatePass(shop, card);
      } catch (e) {
        console.error("[google] object update failed", { shopId: shop.id, cardId: card.id }, e);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, rows.length) }, worker));
}

export const googleWallet: WalletProvider = {
  async createPass(shop, card): Promise<PassArtifact> {
    const e = getEnv();
    if (!isGoogleConfigured()) throw new Error("Google Wallet is not configured");
    const issuerId = e.GOOGLE_WALLET_ISSUER_ID!;
    await ensureClass(shop);
    const object = buildLoyaltyObject(shop, card, issuerId, e.NEXT_PUBLIC_APP_URL, await liveOffer(db, card));
    const classObj = buildLoyaltyClass(shop, issuerId, e.NEXT_PUBLIC_APP_URL);
    const jwt = await buildSaveJwt(object, classObj, e.GOOGLE_WALLET_SA_EMAIL!, pemFromEnv(e.GOOGLE_WALLET_SA_KEY_PEM)!, [e.NEXT_PUBLIC_APP_URL]);
    await setGoogleObjectId(db, shop.id, card.id, object.id);
    return { kind: "google", saveUrl: `https://pay.google.com/gp/v/save/${jwt}` };
  },
  async updatePass(shop, card) {
    const e = getEnv();
    if (!isGoogleConfigured() || !card.googleObjectId) return;
    const offer = await liveOffer(db, card);
    const body = buildLoyaltyObject(shop, card, e.GOOGLE_WALLET_ISSUER_ID!, e.NEXT_PUBLIC_APP_URL, offer);
    if (e.WALLET_DRY_RUN_BOOL) return console.log("[google] dry-run: would PATCH object", card.googleObjectId);
    let updated: ObjectResponse;
    try {
      updated = (await client().request<ObjectResponse>({ url: `${API}/loyaltyObject/${card.googleObjectId}`, method: "PATCH", data: body })).data;
    } catch (err) {
      if ((err as { response?: { status?: number } }).response?.status === 404) return; // never saved
      throw err;
    }
    const keep = withoutOldOffers(updated.messages, offer?.id ?? null);
    if (keep) await client().request({ url: `${API}/loyaltyObject/${card.googleObjectId}`, method: "PATCH", data: { messages: keep } });
    if (offer) await notifyOnce(card.googleObjectId, updated, offerMessage(shop, offer));
    const locked = lockedRewardMessage(card);
    if (locked) await notifyOnce(card.googleObjectId, updated, locked);
  },
};
