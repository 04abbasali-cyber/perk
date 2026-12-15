import { createClient } from "@supabase/supabase-js";
import { db } from "@/lib/db/client";
import { shopDrafts, shops } from "@/lib/db/schema";
import { getEnv } from "@/lib/env";
import { isStorageConfigured } from "./logos";

const KEEP_MS = 3 * 24 * 60 * 60_000;
const MAX_FOLDERS = 300;

/**
 * Delete images uploaded during sign-up (drafts/<id>/…) that no café or saved design uses, once
 * they're a few days old. Anyone can upload there before signing up, so without this they pile up.
 */
export async function pruneDraftUploads(now: Date = new Date()): Promise<{ removed: number }> {
  if (!isStorageConfigured()) return { removed: 0 };
  const env = getEnv();
  const bucket = createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }).storage.from(env.SUPABASE_LOGO_BUCKET);

  const used = new Set<string>();
  for (const s of await db.select({ a: shops.logoUrl, b: shops.coverUrl, c: shops.stampImageUrl }).from(shops)) {
    for (const u of [s.a, s.b, s.c]) if (u) used.add(u);
  }
  for (const d of await db.select({ data: shopDrafts.data }).from(shopDrafts)) {
    for (const u of [d.data.logoUrl, d.data.coverUrl, d.data.stampImageUrl]) if (u) used.add(u);
  }

  const { data: folders, error } = await bucket.list("drafts", { limit: MAX_FOLDERS });
  if (error) throw error;
  const stale: string[] = [];
  for (const f of folders ?? []) {
    const { data: files } = await bucket.list(`drafts/${f.name}`, { limit: 50 });
    for (const file of files ?? []) {
      const path = `drafts/${f.name}/${file.name}`;
      const created = file.created_at ? new Date(file.created_at).getTime() : now.getTime();
      if (now.getTime() - created < KEEP_MS) continue;
      if (used.has(bucket.getPublicUrl(path).data.publicUrl)) continue;
      stale.push(path);
    }
  }
  if (stale.length) {
    const { error: rmError } = await bucket.remove(stale);
    if (rmError) throw rmError;
  }
  return { removed: stale.length };
}
