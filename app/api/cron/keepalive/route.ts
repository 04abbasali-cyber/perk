import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { pruneAbandonedCards } from "@/lib/domain/cards";
import { closeExpiredOffers } from "@/lib/domain/offers";
import { getShopById } from "@/lib/db/queries/shops";
import { notifyOfferWallets } from "@/lib/wallet";
import { pruneRateLimits } from "@/lib/security/rate-limit";
import { pruneDraftUploads } from "@/lib/storage/cleanup";
import { sendBillingReminders } from "@/lib/billing/reminders";
import { sendOwnerEmail } from "@/lib/email/send";

/**
 * Daily Vercel Cron. Keeps the free Supabase project awake (it pauses after a week with no
 * database activity), takes finished offers off the passes, and tidies up: abandoned guest cards, old rate-limit counters, and images
 * uploaded during sign-up that nobody used.
 * Vercel sends `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
 */
export async function GET(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  await db.execute(sql`select 1`);
  const jobs = {
    offers: async () => {
      for (const id of new Set((await closeExpiredOffers(db)).map((o) => o.shopId))) {
        const shop = await getShopById(db, id);
        if (shop) await notifyOfferWallets(shop);
      }
    },
    cards: () => pruneAbandonedCards(db, null),
    rateLimits: () => pruneRateLimits(db),
    uploads: () => pruneDraftUploads(),
    billing: () => sendBillingReminders(db, sendOwnerEmail),
  };
  const results: Record<string, string> = {};
  for (const [name, run] of Object.entries(jobs)) {
    try {
      const r = await run();
      results[name] = r && typeof r === "object" ? JSON.stringify(r) : "ok";
    } catch (e) {
      console.error(`[cron] ${name} cleanup failed`, e);
      results[name] = "failed";
    }
  }
  return Response.json({ ok: true, at: new Date().toISOString(), results });
}
