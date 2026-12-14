import { cookies } from "next/headers";
import { signCardCookie, verifyCardCookie } from "@/lib/security/card-tokens";

export function cardCookieName(shopId: string): string {
  return `perk_card_${shopId}`;
}

/** The card this browser holds for the shop. The cookie is signed, so knowing a card id isn't enough. */
export async function readCardCookie(shopId: string): Promise<string | null> {
  return verifyCardCookie((await cookies()).get(cardCookieName(shopId))?.value);
}

/** Only callable from server actions / route handlers (Next.js restriction). */
export async function setCardCookie(shopId: string, cardId: string): Promise<void> {
  (await cookies()).set(cardCookieName(shopId), signCardCookie(cardId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/** True when this browser holds the given card (route handlers and pages). */
export async function holdsCard(shopId: string, cardId: string): Promise<boolean> {
  return (await readCardCookie(shopId)) === cardId;
}
