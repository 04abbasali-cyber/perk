import { eq, lt } from "drizzle-orm";
import type { DbOrTx } from "@/lib/db/client";
import { shopDrafts, shops, type ShopDraftData } from "@/lib/db/schema";

/** Drafts older than this are ignored (and cleaned up on the next save). */
export const DRAFT_TTL_MS = 30 * 86_400_000;

export async function saveDraft(db: DbOrTx, email: string, data: ShopDraftData, now = new Date()): Promise<void> {
  const key = email.trim().toLowerCase();
  await db
    .insert(shopDrafts)
    .values({ email: key, data, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: shopDrafts.email, set: { data, updatedAt: now } });
  await db.delete(shopDrafts).where(lt(shopDrafts.updatedAt, new Date(now.getTime() - DRAFT_TTL_MS)));
}

export async function getDraft(db: DbOrTx, email: string, now = new Date()): Promise<ShopDraftData | null> {
  const [row] = await db.select().from(shopDrafts).where(eq(shopDrafts.email, email.trim().toLowerCase()));
  if (!row || now.getTime() - row.updatedAt.getTime() > DRAFT_TTL_MS) return null;
  return row.data;
}

/** Drafts saved before a Google sign-in wait under a random key until we know the owner's email. */
export const PENDING_DRAFT_PREFIX = "pending:";

/** Move a pending draft onto the owner's email. Returns whether there was one to move. */
export async function claimDraft(db: DbOrTx, pendingKey: string, email: string, now = new Date()): Promise<boolean> {
  if (!pendingKey.startsWith(PENDING_DRAFT_PREFIX)) return false;
  const data = await getDraft(db, pendingKey, now);
  if (!data) return false;
  await saveDraft(db, email, data, now);
  await deleteDraft(db, pendingKey);
  return true;
}

export async function deleteDraft(db: DbOrTx, email: string): Promise<void> {
  await db.delete(shopDrafts).where(eq(shopDrafts.email, email.trim().toLowerCase()));
}

export async function isSlugTaken(db: DbOrTx, slug: string): Promise<boolean> {
  const rows = await db.select({ id: shops.id }).from(shops).where(eq(shops.slug, slug.trim().toLowerCase()));
  return rows.length > 0;
}
