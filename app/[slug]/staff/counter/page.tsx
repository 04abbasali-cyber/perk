import { notFound } from "next/navigation";
import { db } from "@/lib/db/client";
import { getShopBySlug, publicShop } from "@/lib/db/queries/shops";
import { hasStaffAccess } from "@/lib/staff/auth";
import { ShopHeader } from "../../shop-header";
import { PinForm } from "../pin-form";
import { CounterQr } from "./counter-qr";

export const metadata = { title: "Counter screen", robots: { index: false } };

/** For a tablet or spare phone at the till: the self-stamp QR, changing every 30 seconds. */
export default async function CounterPage({ params }: PageProps<"/[slug]/staff/counter">) {
  const { slug } = await params;
  const shop = await getShopBySlug(db, slug);
  if (!shop) notFound();
  const ok = await hasStaffAccess(shop);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-1 flex-col items-center px-5 py-8 text-center">
      <ShopHeader shop={publicShop(shop)} subtitle="Scan to stamp your card" />
      {ok ? <CounterQr slug={slug} /> : <div className="mt-8 w-full max-w-md text-left"><PinForm slug={slug} /></div>}
    </main>
  );
}
