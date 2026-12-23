import { NextResponse } from "next/server";
import { smsEnabled } from "@/lib/sms/verify";
import { DEMO_SHOP_SLUG } from "@/lib/site";
import { db } from "@/lib/db/client";
import { getShopBySlug } from "@/lib/db/queries/shops";
import { resolveCard } from "@/lib/db/queries/cards";
import { createInstantCard, pruneAbandonedCards } from "@/lib/domain/cards";
import { instantTermsWording } from "@/lib/domain/consent";
import { readCardCookie, setCardCookie } from "@/lib/cookies/card-cookie";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { detectPlatform } from "@/lib/ua";
import { isGoogleConfigured } from "@/lib/wallet/google";
import { track } from "@/lib/analytics";
import { shopBillingState } from "@/lib/billing/stripe";
import { isPaused } from "@/lib/billing/state";

/** Link previews and crawlers fetch URLs too; they must never create cards. */
const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|slack|embedly|quora|pinterest|vkshare|w3c_validator|curl|wget|python|node-fetch|axios|headless/i;

/**
 * The poster's QR / NFC link: scan, tap Add, done. On a phone this makes the card (or finds the one
 * this browser already has), then opens the card page, which adds it to the wallet; anywhere else it shows the shop page.
 */
export async function GET(req: Request, ctx: RouteContext<"/[slug]/add">) {
  const { slug } = await ctx.params;
  const url = new URL(req.url);
  const to = (path: string) => NextResponse.redirect(new URL(path, url), 302);
  const shop = await getShopBySlug(db, slug);
  if (!shop) return to("/");

  const ua = req.headers.get("user-agent");
  const platform = detectPlatform(ua);
  const wallet = platform === "ios" ? "apple" : platform === "android" && isGoogleConfigured() ? "google" : null;
  if (!wallet || !ua || BOT_RE.test(ua)) return to(`/${slug}`);

  const held = await readCardCookie(shop.id);
  let card = held ? await resolveCard(db, shop.id, held) : null;
  const reused = !!card;
  if (!card) {
    // Paused for billing: no new cards. The shop page explains.
    if (isPaused(shopBillingState(shop))) return to(`/${slug}`);
    const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
    const rl = await checkRateLimit(db, `card_create:${ip}`, 30, 60 * 60_000);
    if (!rl.allowed) return to(`/${slug}?error=rate_limited`);
    card = await createInstantCard(db, shop.id, instantTermsWording(shop.name), new Date(), { phones: smsEnabled() && shop.slug !== DEMO_SHOP_SLUG });
    pruneAbandonedCards(db, shop.id).catch((e) => console.error("[cards] prune failed", e));
  }
  await setCardCookie(shop.id, card.id);
  track("card_issued", { platform: wallet, reused, instant: true }, { shopSlug: slug });
  // Land on the card page, which opens the pass itself: after Add, Safari is left showing the card and its
  // "get your free stamps" box instead of a blank tab.
  return to(`/${slug}/card/${card.id}?add=${wallet}`);
}

/** Never create anything for a HEAD probe. */
export async function HEAD() {
  return new Response(null, { status: 200 });
}
