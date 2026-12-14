import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { getCard } from "@/lib/db/queries/cards";
import { verifyOpenToken } from "@/lib/security/card-tokens";
import { ShopHeader } from "../../../shop-header";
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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
      <ShopHeader shop={publicShop(shop)} subtitle="Stamp card" />
      <section className="mt-8 rounded-3xl border border-line bg-paper p-6">
        {valid ? (
          <>
            <h1 className="text-[20px] font-semibold tracking-[-0.01em]">{gift > 0 ? `Collect your ${gift} free ${gift === 1 ? "stamp" : "stamps"}` : "Open your card here?"}</h1>
            <p className="mt-2 text-[15px] leading-[1.55] text-ink-soft">{gift > 0 ? `This confirms your email and adds the stamps to your ${shop.name} card on this phone.` : `Your ${shop.name} card, with ${card.stamps} ${card.stamps === 1 ? "stamp" : "stamps"}, will open on this phone.`} The link works once.</p>
            <div className="mt-5"><OpenHereButton slug={slug} cardId={card.id} token={token} label={gift > 0 ? "Confirm and collect" : undefined} /></div>
          </>
        ) : (
          <>
            <h1 className="text-[20px] font-semibold tracking-[-0.01em]">This link has expired</h1>
            <p className="mt-2 text-[15px] leading-[1.55] text-ink-soft">Links work once, for 24 hours. Ask for a new one from your card page.</p>
            <Link href={`/${slug}/card/${card.id}`} className="mt-5 flex h-12 items-center justify-center rounded-xl bg-ink text-[15px] font-semibold text-white">Get a new link</Link>
          </>
        )}
      </section>
    </main>
  );
}
