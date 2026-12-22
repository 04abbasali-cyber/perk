"use server";

import { revalidatePath } from "next/cache";
import { track } from "@/lib/analytics";
import { requireShop } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { isDomainError } from "@/lib/domain/errors";
import { endOffer, parseOffer, sendOffer } from "@/lib/domain/offers";
import { scheduleOfferWalletUpdate } from "@/lib/wallet";

export type OfferState = { errors?: { text?: string; ends?: string }; error?: string };

export async function sendShopOffer(_prev: OfferState, formData: FormData): Promise<OfferState> {
  const { shop } = await requireShop();
  const field = (k: string) => String(formData.get(k) ?? "");
  const parsed = parseOffer({ kind: field("kind"), text: field("text"), endsOn: field("endsOn"), endsAt: field("endsAt") });
  if (!parsed.ok) return { errors: parsed.errors };
  try {
    const offer = await sendOffer(db, shop.id, parsed.data);
    scheduleOfferWalletUpdate(shop);
    track("offer_sent", { kind: offer.kind, recipients: offer.recipients }, { shopSlug: shop.slug });
  } catch (e) {
    if (isDomainError(e)) return { error: e.message };
    throw e;
  }
  revalidatePath("/dashboard/offers");
  return {};
}

export async function endShopOffer(offerId: string): Promise<void> {
  const { shop } = await requireShop();
  if (await endOffer(db, shop.id, offerId)) scheduleOfferWalletUpdate(shop);
  revalidatePath("/dashboard/offers");
}
