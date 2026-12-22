import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { getCard } from "@/lib/db/queries/cards";
import { verifyOpenToken } from "@/lib/security/card-tokens";
import { CardSheet, SHEET_TEXT, SHEET_TITLE } from "../../../shop-header";
import { buttonClass } from "@/components/ui/button";
import { OpenHereButton } from "../client";

export const metadata = { robots: { index: false, follow: false } };

/** Landing page for the emailed link. Loading it changes nothing; the button moves the card here. */
export default async function OpenCardPage({ params, searchParams }: PageProps<"/[slug]/card/[cardId]/open">) {
  const { slug, cardId } = await params;
  const sp = await searchParams;
  const shop = await getShopBySlug(db, slug);
  if (!shop) notFound();
  const card = await getCard(db, shop.id, cardId);
  if (!card) notFound();
  const token = typeof sp.t === "string" ? sp.t : "";
  const valid = !sp.expired && !!card.email && !!verifyOpenToken(card.id, card.email, token);
  const gift = card.pendingWelcomeStamps;

  return (
    <CardSheet shop={publicShop(shop)}>
        {valid ? (
          <>
            <h1 className={SHEET_TITLE}>{gift > 0 ? `Collect your ${gift} free ${gift === 1 ? "stamp" : "stamps"}` : "Open your card here?"}</h1>
            <p className={SHEET_TEXT}>{gift > 0 ? `This confirms your email and adds the stamps to your ${shop.name} card on this phone.` : `Your ${shop.name} card, with ${card.stamps} ${card.stamps === 1 ? "stamp" : "stamps"}, will open on this phone.`} The link works once.</p>
            <div className="mt-5"><OpenHereButton slug={slug} cardId={card.id} token={token} label={gift > 0 ? "Confirm and collect" : undefined} /></div>
          </>
        ) : (
          <>
            <h1 className={SHEET_TITLE}>This link has expired</h1>
            <p className={SHEET_TEXT}>Links work once, for 24 hours. Ask for a new one from your card page.</p>
            <Link href={`/${slug}/card/${card.id}`} className={buttonClass("ink", "lg", "mt-5 w-full")}>Get a new link</Link>
          </>
        )}
    </CardSheet>
  );
}
