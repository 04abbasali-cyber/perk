import { and, asc, desc, eq, isNotNull, lt, sql } from "drizzle-orm";
import type { DbOrTx } from "@/lib/db/client";
import { cards, events, shops } from "@/lib/db/schema";
import { UNDO_NOTE } from "@/lib/domain/cards";

const DAY = 86_400_000;
/** Members not stamped for this long show up under "Haven't seen in a while". */
export const AWAY_AFTER_DAYS = 21;
export const INSIGHT_WINDOW_DAYS = 30;

export type Insights = {
  members: number;
  newMembers30d: number;
  /** Share (0–1) of members who got a stamp on a later day than they joined. Null with no members. */
  cameBack: number | null;
  visits30d: number;
  visitsToday: number;
  freeDrinks30d: number;
};

export type PersonRow = { id: string; firstName: string | null; shortCode: string; stamps: number; lastSeen: Date };

/** The four numbers on the owner's overview. "Visits" counts real stamps, not welcome bonuses or owner fixes. */
export async function getInsights(db: DbOrTx, shopId: string, now: Date = new Date()): Promise<Insights> {
  const since = new Date(now.getTime() - INSIGHT_WINDOW_DAYS * DAY).toISOString();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  // A visit is a staff or customer stamp; an undone stamp (an adjust entry noted UNDO_NOTE) takes one back.
  const visit = sql`(${events.type} = 'stamp' or (${events.type} = 'adjust' and ${events.note} like ${UNDO_NOTE + "%"}))`;
  const [ev] = await db
    .select({
      visits30d: sql<number>`coalesce(sum(case when ${visit} and ${events.createdAt} >= ${since}::timestamptz then ${events.delta} else 0 end), 0)::int`,
      visitsToday: sql<number>`coalesce(sum(case when ${visit} and ${events.createdAt} >= ${today}::timestamptz then ${events.delta} else 0 end), 0)::int`,
      freeDrinks30d: sql<number>`count(*) filter (where ${events.type} = 'redeem' and ${events.createdAt} >= ${since}::timestamptz)::int`,
    })
    .from(events)
    .where(eq(events.shopId, shopId));
  const [members] = await db
    .select({
      total: sql<number>`count(*)::int`,
      new30d: sql<number>`count(*) filter (where ${cards.createdAt} >= ${since}::timestamptz)::int`,
      cameBack: sql<number>`count(*) filter (where exists (
        select 1 from events e where e.card_id = "cards"."id" and e.type = 'stamp'
          and (e.created_at at time zone 'UTC')::date > ("cards"."created_at" at time zone 'UTC')::date))::int`,
    })
    .from(cards)
    .where(eq(cards.shopId, shopId));
  const total = members?.total ?? 0;
  return {
    members: total,
    newMembers30d: members?.new30d ?? 0,
    cameBack: total ? (members?.cameBack ?? 0) / total : null,
    visits30d: ev?.visits30d ?? 0,
    visitsToday: ev?.visitsToday ?? 0,
    freeDrinks30d: ev?.freeDrinks30d ?? 0,
  };
}

/** Members one stamp from the final reward, most recent visit first. */
export async function oneCoffeeAway(db: DbOrTx, shopId: string, limit = 6): Promise<PersonRow[]> {
  const lastSeen = sql<Date>`coalesce(${cards.lastStampedAt}, ${cards.createdAt})`;
  return db
    .select({ id: cards.id, firstName: cards.firstName, shortCode: cards.shortCode, stamps: cards.stamps, lastSeen })
    .from(cards)
    .innerJoin(shops, eq(shops.id, cards.shopId))
    .where(and(eq(cards.shopId, shopId), eq(cards.stamps, sql`${shops.stampsRequired} - 1`)))
    .orderBy(desc(lastSeen))
    .limit(limit)
    .then(mapDates);
}

/** Members who used to come in but haven't been stamped in AWAY_AFTER_DAYS. Most stamps first: they're closest to a reward. */
export async function notSeenLately(db: DbOrTx, shopId: string, now: Date = new Date(), limit = 6): Promise<PersonRow[]> {
  const cutoff = new Date(now.getTime() - AWAY_AFTER_DAYS * DAY);
  return db
    .select({ id: cards.id, firstName: cards.firstName, shortCode: cards.shortCode, stamps: cards.stamps, lastSeen: cards.lastStampedAt })
    .from(cards)
    .where(and(eq(cards.shopId, shopId), isNotNull(cards.lastStampedAt), lt(cards.lastStampedAt, cutoff)))
    .orderBy(desc(cards.stamps), asc(cards.lastStampedAt))
    .limit(limit)
    .then((rows) => mapDates(rows.map((r) => ({ ...r, lastSeen: r.lastSeen! }))));
}

/** Raw sql<Date> columns come back as strings on some drivers. */
function mapDates(rows: { id: string; firstName: string | null; shortCode: string; stamps: number; lastSeen: Date | string }[]): PersonRow[] {
  return rows.map((r) => ({ ...r, lastSeen: r.lastSeen instanceof Date ? r.lastSeen : new Date(r.lastSeen) }));
}
