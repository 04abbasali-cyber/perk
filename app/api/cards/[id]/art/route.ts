import { db } from "@/lib/db/client";
import { getCardByIdAny } from "@/lib/db/queries/cards";
import { HERO_H, HERO_W } from "@/lib/card-art";
import { renderCardArtPng } from "@/lib/wallet/strip-image";

/**
 * A card's art as a PNG: Google Wallet's hero image (1032×812), the same card art as Apple's strip in a taller layout.
 * Public because Google fetches it; the card id is the bearer credential, as for the pass itself.
 * The URL carries a version, so it can be cached for a long time.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/cards/[id]/art">) {
  const { id } = await ctx.params;
  const found = await getCardByIdAny(db, id);
  if (!found) return new Response("Not found", { status: 404 });
  const png = await renderCardArtPng(found.shop, found.card.stamps, { width: HERO_W, height: HERO_H });
  return new Response(new Uint8Array(png), {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400, immutable" },
  });
}
