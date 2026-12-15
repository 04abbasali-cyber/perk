import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { googleSignInEnabled } from "@/lib/auth/providers";
import { GOOGLE_INTENTS, GOOGLE_NONCE_COOKIE, googleAuthUrl, signGoogleState, type GoogleIntent } from "@/lib/auth/google-customer";
import { detectPlatform } from "@/lib/ua";
import { isGoogleConfigured } from "@/lib/wallet/google";

/** Customer "Continue with Google": remember what they were doing, then off to Google. */
export async function GET(req: NextRequest, ctx: RouteContext<"/[slug]/google">) {
  const { slug } = await ctx.params;
  const env = getEnv();
  const q = req.nextUrl.searchParams;
  const back = new URL(q.get("card") ? `/${slug}/card/${q.get("card")}` : `/${slug}`, env.NEXT_PUBLIC_APP_URL);
  if (!googleSignInEnabled(env)) return NextResponse.redirect(back);

  const doRaw = q.get("do") ?? "join";
  if (!(GOOGLE_INTENTS as readonly string[]).includes(doRaw)) return NextResponse.redirect(back);
  // New cards go to the wallet this phone has, unless they chose a web card.
  const device = detectPlatform(req.headers.get("user-agent"));
  const platform: GoogleIntent["platform"] = q.get("platform") === "web" ? "web" : device === "ios" ? "apple" : device === "android" && isGoogleConfigured() ? "google" : "web";
  const intent: GoogleIntent = {
    do: doRaw as GoogleIntent["do"],
    slug,
    ...(q.get("card") ? { card: q.get("card")! } : {}),
    ...(doRaw === "join" ? { platform } : {}),
    ...(q.get("then") === "scan" && q.get("t") ? { then: "scan", t: q.get("t")! } : {}),
  };

  const nonce = randomBytes(16).toString("base64url");
  (await cookies()).set(GOOGLE_NONCE_COOKIE, nonce, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return NextResponse.redirect(googleAuthUrl({ clientId: env.AUTH_GOOGLE_ID!, appUrl: env.NEXT_PUBLIC_APP_URL, state: signGoogleState(intent, nonce, env.AUTH_SECRET) }));
}
