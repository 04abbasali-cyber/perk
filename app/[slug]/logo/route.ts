import { db } from "@/lib/db/client";
import { getShopBySlug } from "@/lib/db/queries/shops";
import { brandTile, GOOGLE_LOGO_PX } from "@/lib/wallet/assets";

/**
 * A café's logo as a square PNG with room to spare, for Google Wallet (which crops it to a circle). Cafés
 * without a logo get their stamp. The URL carries a version, so it can be cached for a long time.
 */
export async function GET(_req: Request, ctx: RouteContext<"/[slug]/logo">) {
  const { slug } = await ctx.params;
  const shop = await getShopBySlug(db, slug);
  if (!shop) return new Response("Not found", { status: 404 });
  const png = await brandTile(shop, GOOGLE_LOGO_PX);
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400, immutable" } });
}
