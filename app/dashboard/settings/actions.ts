"use server";

import { revalidatePath } from "next/cache";
import { requireShop } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { rotateQrSecret, rotateStaffPin, updateShopSettings } from "@/lib/db/queries/shops";
import { fieldErrors, formToObject, shopSettingsSchema, SETTINGS_KEYS, type FieldErrors } from "@/lib/validation/shop";
import { checkImageUrls } from "@/lib/storage/logos";
import { updateGoogleClass } from "@/lib/wallet/google";
import { passContentChanged, scheduleShopWalletUpdate } from "@/lib/wallet";

export type SettingsState = { ok?: boolean; errors?: FieldErrors };

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const { shop } = await requireShop();
  const values = formToObject(formData, SETTINGS_KEYS);
  const parsed = shopSettingsSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const bad = checkImageUrls(parsed.data, shop);
  if (bad) return { errors: { [bad]: "That image didn't come from an upload here. Upload it again." } };
  const updated = await updateShopSettings(db, shop.id, parsed.data);
  const brandingChanged =
    updated.name !== shop.name || updated.brandColor !== shop.brandColor || updated.logoUrl !== shop.logoUrl ||
    updated.nearbyAlerts !== shop.nearbyAlerts || updated.latitude !== shop.latitude || updated.longitude !== shop.longitude;
  if (brandingChanged) updateGoogleClass(updated).catch((e) => console.error("[google] class update failed", e));
  // updateShopSettings already bumped every card's updated_at, so the pass endpoint will serve the new
  // version. Nothing asks for it until we push, so the wallet passes go stale without this.
  if (passContentChanged(shop, updated)) scheduleShopWalletUpdate(updated);
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

export async function rotatePin(): Promise<void> {
  const { shop } = await requireShop();
  await rotateStaffPin(db, shop.id);
  revalidatePath("/dashboard", "layout");
}

export async function rotateQr(): Promise<void> {
  const { shop } = await requireShop();
  await rotateQrSecret(db, shop.id);
  revalidatePath("/dashboard", "layout");
}
