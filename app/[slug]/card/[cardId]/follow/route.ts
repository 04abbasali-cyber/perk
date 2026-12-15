import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { getShopBySlug } from "@/lib/db/queries/shops";
import { getCard, resolveCard } from "@/lib/db/queries/cards";
import { holdsCard, setCardCookie } from "@/lib/cookies/card-cookie";
import { passLinkKeyIsCurrent } from "@/lib/security/card-tokens";

/**
 * Hands this browser a card it has a right to, then shows it:
 * - a merged duplicate's holder gets the card it was folded into (same phone, same owner);
 * - `?k=` from the pass's own link gets that card (the key changes with every stamp).
 */
export async function GET(req: Request, ctx: RouteContext<"/[slug]/card/[cardId]/follow">) {
  const { slug, cardId } = await ctx.params;
  const shop = await getShopBySlug(db, slug);
  if (!shop) return NextResponse.redirect(new URL("/", req.url), 302);
  const card = await getCard(db, shop.id, cardId);
  const target = card ? await resolveCard(db, shop.id, card.id) : null;
  if (!card || !target) return NextResponse.redirect(new URL(`/${slug}`, req.url), 302);
  const key = new URL(req.url).searchParams.get("k");
  const fromPass = !!key && passLinkKeyIsCurrent(card, key);
  if (fromPass || (target.id !== card.id && (await holdsCard(shop.id, card.id)))) await setCardCookie(shop.id, target.id);
  return NextResponse.redirect(new URL(`/${slug}/card/${target.id}`, req.url), 302);
}
