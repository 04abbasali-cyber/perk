import { cookies, headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { getShopBySlug } from "@/lib/db/queries/shops";
import { exchangeGoogleCode, GOOGLE_NONCE_COOKIE, readGoogleState } from "@/lib/auth/google-customer";
import { applyGoogleIntent } from "@/lib/domain/google-cards";
import { consentWording } from "@/lib/domain/consent";
import { readCardCookie, setCardCookie } from "@/lib/cookies/card-cookie";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { scheduleWalletUpdate } from "@/lib/wallet";
import { track } from "@/lib/analytics";
import { shopBillingState } from "@/lib/billing/stripe";
import { isPaused } from "@/lib/billing/state";

/** Google sends the customer back here with a code; turn it into their card. */
export async function GET(req: NextRequest) {
  const env = getEnv();
  const app = env.NEXT_PUBLIC_APP_URL;
  const jar = await cookies();
  const q = req.nextUrl.searchParams;
  const intent = readGoogleState(q.get("state"), jar.get(GOOGLE_NONCE_COOKIE)?.value, env.AUTH_SECRET);
  jar.delete(GOOGLE_NONCE_COOKIE);
  if (!intent) return NextResponse.redirect(new URL("/", app));

  const shop = await getShopBySlug(db, intent.slug);
  if (!shop) return NextResponse.redirect(new URL("/", app));
  const back = (notice: string) => NextResponse.redirect(new URL(`${intent.card ? `/${shop.slug}/card/${intent.card}` : `/${shop.slug}`}?gerr=${notice}`, app));

  const code = q.get("code");
  if (!code || q.get("error")) return back("cancelled");

  let profile;
  try {
    profile = await exchangeGoogleCode({ code, clientId: env.AUTH_GOOGLE_ID ?? "", clientSecret: env.AUTH_GOOGLE_SECRET ?? "", appUrl: app });
  } catch (e) {
    console.error("[google] customer sign-in failed", e);
    return back("failed");
  }

  if (intent.do === "join") {
    // Paused for billing: no new cards. The shop page explains.
    if (isPaused(shopBillingState(shop))) return NextResponse.redirect(new URL(`/${shop.slug}`, app));
    const h = await headers();
    const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
    const rl = await checkRateLimit(db, `card_create:${ip}`, 30, 60 * 60_000);
    if (!rl.allowed) return NextResponse.redirect(new URL(`/${shop.slug}?error=rate_limited`, app));
  }

  const out = await applyGoogleIntent(db, shop, intent, profile, await readCardCookie(shop.id), {
    terms: consentWording("terms", shop.name),
    marketing: consentWording("marketing", shop.name),
  });
  if (out.notice === "lost" || out.notice === "mismatch") return back(out.notice);
  if (out.hold) await setCardCookie(shop.id, out.cardId);
  if (out.changed) scheduleWalletUpdate(shop, out.changed);
  track("card_google", { intent: intent.do, welcome_granted: out.granted, notice: out.notice ?? null }, { shopSlug: shop.slug });

  const p = new URLSearchParams();
  if (intent.do === "join" && intent.platform && intent.platform !== "web") p.set("add", intent.platform);
  if (out.granted > 0) p.set("welcome", "1");
  if (out.notice) p.set("gerr", out.notice);
  return NextResponse.redirect(new URL(`/${shop.slug}/card/${out.cardId}${p.size ? `?${p}` : ""}`, app));
}
