"use server";

import { randomUUID } from "node:crypto";
import { db } from "@/lib/db/client";
import { getOwnerEmail } from "@/lib/auth/session";
import { getShopForOwnerEmail } from "@/lib/db/queries/shops";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { clientIp } from "@/lib/staff/auth";
import { uploadImage } from "@/lib/storage/logos";
import type { ImageKind } from "@/lib/storage/kinds";

export type UploadResult = { url: string } | { error: string };

const KINDS: ImageKind[] = ["logo", "cover", "stamp"];

/**
 * Upload one designer image as soon as it's picked, so it shows on the card straight away and
 * there's nothing to forget at save time. Works before sign-up too (the /start designer): those
 * land under drafts/ and are only kept if the design is saved. Rate-limited per network.
 */
export async function uploadDesignImage(formData: FormData): Promise<UploadResult> {
  const kind = String(formData.get("kind")) as ImageKind;
  const file = formData.get("file");
  if (!KINDS.includes(kind) || !(file instanceof File) || file.size === 0) return { error: "Pick an image to upload." };

  const email = await getOwnerEmail();
  const shop = email ? await getShopForOwnerEmail(db, email) : null;
  const rl = await checkRateLimit(db, email ? `upload:${email}` : `upload:${await clientIp()}`, email ? 60 : 25, 60 * 60_000);
  if (!rl.allowed) return { error: "That's a lot of uploads. Wait a few minutes and try again." };

  try {
    return { url: await uploadImage(kind, shop ? shop.slug : `drafts/${randomUUID()}`, file) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed. Try again." };
  }
}
