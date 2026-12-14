import { db } from "@/lib/db/client";
import { getCardByIdAny } from "@/lib/db/queries/cards";
import { holdsCard } from "@/lib/cookies/card-cookie";
import { googleWallet, isGoogleConfigured } from "@/lib/wallet/google";

/** Redirects to the Google Wallet save link for this card. */
export async function GET(req: Request, ctx: RouteContext<"/api/cards/[id]/google-save">) {
  const { id } = await ctx.params;
  const found = await getCardByIdAny(db, id);
  if (!found) return new Response("Not found", { status: 404 });
  // Only the phone holding the card can download its pass; anyone else lands on the locked card page.
  if (!(await holdsCard(found.shop.id, found.card.id))) return Response.redirect(new URL(`/${found.shop.slug}/card/${found.card.id}`, req.url), 302);
  if (!isGoogleConfigured()) {
    return Response.redirect(new URL(`/${found.shop.slug}/card/${id}?wallet=google-unavailable`, req.url), 302);
  }
  try {
    const art = await googleWallet.createPass(found.shop, found.card);
    if (art.kind !== "google") throw new Error("unexpected artifact");
    return Response.redirect(art.saveUrl, 302);
  } catch (e) {
    console.error("[google] save link failed", { cardId: id }, e);
    return Response.redirect(new URL(`/${found.shop.slug}/card/${id}?wallet=google-error`, req.url), 302);
  }
}
