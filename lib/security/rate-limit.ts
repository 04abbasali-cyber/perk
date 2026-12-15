import { eq, sql } from "drizzle-orm";
import { rateLimits } from "@/lib/db/schema";
import type { DbOrTx } from "@/lib/db/client";

export type RateLimitResult = { allowed: boolean; remaining: number };

/**
 * Fixed-window counter stored in Postgres. One upsert per check.
 * The window restarts when the stored window_start is older than `windowMs`.
 */
export async function checkRateLimit(
  db: DbOrTx,
  key: string,
  limit: number,
  windowMs: number,
  now: Date = new Date(),
): Promise<RateLimitResult> {
  const cutoff = new Date(now.getTime() - windowMs).toISOString();
  const nowIso = now.toISOString();
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStart} < ${cutoff}::timestamptz THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStart: sql`CASE WHEN ${rateLimits.windowStart} < ${cutoff}::timestamptz THEN ${nowIso}::timestamptz ELSE ${rateLimits.windowStart} END`,
      },
    })
    .returning();
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count) };
}

/** Read a counter without adding to it: true when `key` already hit `limit` inside the window. */
export async function isRateLimited(db: DbOrTx, key: string, limit: number, windowMs: number, now: Date = new Date()): Promise<boolean> {
  const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, key));
  return !!row && row.windowStart.getTime() > now.getTime() - windowMs && row.count >= limit;
}

/** Drop counters whose window ended long ago (daily cleanup). */
export async function pruneRateLimits(db: DbOrTx, olderThanMs = 2 * 24 * 60 * 60_000, now: Date = new Date()): Promise<void> {
  await db.delete(rateLimits).where(sql`${rateLimits.windowStart} < ${new Date(now.getTime() - olderThanMs).toISOString()}::timestamptz`);
}

/** Wrong staff PINs allowed per café per hour, from any number of networks, before staff mode locks. */
export const STAFF_PIN_SHOP_LIMIT = { limit: 20, windowMs: 60 * 60_000 } as const;
export const staffPinFailKey = (shopId: string) => `pinfail:${shopId}`;
