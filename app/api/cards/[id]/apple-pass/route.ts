import { db } from "@/lib/db/client";
import { getCardByIdAny } from "@/lib/db/queries/cards";
import { holdsCard } from "@/lib/cookies/card-cookie";
import { buildApplePass } from "@/lib/wallet/apple";
import { getEnv } from "@/lib/env";

/** Download of a card's Apple Wallet pass, for the browser that holds the card (signed cookie). */
export async function GET(req: Request, ctx: RouteContext<"/api/cards/[id]/apple-pass">) {
  const { id } = await ctx.params;
  const found = await getCardByIdAny(db, id);
  if (!found) return new Response("Not found", { status: 404 });
  // Only the phone holding the card can download its pass; anyone else lands on the locked card page.
  if (!(await holdsCard(found.shop.id, found.card.id))) return Response.redirect(new URL(`/${found.shop.slug}/card/${found.card.id}`, req.url), 302);
  const buffer = await buildApplePass(found.shop, found.card);
  const dry = getEnv().WALLET_DRY_RUN_BOOL;
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": dry ? "application/json" : "application/vnd.apple.pkpass",
      "content-disposition": dry ? "inline" : `attachment; filename="${found.shop.slug}.pkpass"`,
      "cache-control": "no-store",
    },
  });
}
