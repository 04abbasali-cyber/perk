import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

/**
 * Daily Vercel Cron ping. Supabase's free tier pauses a project after a week without database
 * activity, which would take the demo offline; one tiny query a day keeps it awake.
 * Vercel sends `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
 */
export async function GET(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  await db.execute(sql`select 1`);
  return Response.json({ ok: true, at: new Date().toISOString() });
}
