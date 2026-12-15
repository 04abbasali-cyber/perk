import { and, asc, desc, eq, isNotNull, isNull, lt, sql } from "drizzle-orm";
import type { DbOrTx } from "@/lib/db/client";
import { cards, events, shops } from "@/lib/db/schema";
import { UNDO_NOTE } from "@/lib/domain/cards";

/** A shop's cards, minus duplicates that were merged into another card. */
const liveCards = (shopId: string) => and(eq(cards.shopId, shopId), isNull(cards.mergedIntoId))!;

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
    .where(liveCards(shopId));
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
    .where(and(liveCards(shopId), eq(cards.stamps, sql`${shops.stampsRequired} - 1`)))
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
    .where(and(liveCards(shopId), isNotNull(cards.lastStampedAt), lt(cards.lastStampedAt, cutoff)))
    .orderBy(desc(cards.stamps), asc(cards.lastStampedAt))
    .limit(limit)
    .then((rows) => mapDates(rows.map((r) => ({ ...r, lastSeen: r.lastSeen! }))));
}

/** Raw sql<Date> columns come back as strings on some drivers. */
function mapDates(rows: { id: string; firstName: string | null; shortCode: string; stamps: number; lastSeen: Date | string }[]): PersonRow[] {
  return rows.map((r) => ({ ...r, lastSeen: r.lastSeen instanceof Date ? r.lastSeen : new Date(r.lastSeen) }));
}

export type DayPoint = { day: string; visits: number; joined: number };
export type Pulse = {
  /** One entry per UTC day, oldest first, ending today. */
  days: DayPoint[];
  /** Visits in the window before this one, for the trend arrow. */
  visitsPrev: number;
  joinedPrev: number;
  redeemedPrev: number;
  /** Rewards earned but not yet handed over. */
  rewardsWaiting: number;
  /** Members by stamps on their card right now: index = stamps (0..stampsRequired-1). */
  progress: number[];
  stampsRequired: number;
};

/** Day-by-day numbers for the overview chart, the previous window for trends, and where every card sits. */
export async function getPulse(db: DbOrTx, shopId: string, now: Date = new Date(), windowDays = INSIGHT_WINDOW_DAYS): Promise<Pulse> {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = new Date(today - (windowDays - 1) * DAY);
  const prevStart = new Date(start.getTime() - windowDays * DAY).toISOString();
  const visit = sql`(${events.type} = 'stamp' or (${events.type} = 'adjust' and ${events.note} like ${UNDO_NOTE + "%"}))`;
  const dayCol = sql<string>`to_char((${events.createdAt} at time zone 'UTC')::date, 'YYYY-MM-DD')`;

  const [visitRows, joinRows, [prev], [prevJoin], [cardAgg], progressRows, [shop]] = await Promise.all([
    db
      .select({ day: dayCol, n: sql<number>`coalesce(sum(${events.delta}), 0)::int` })
      .from(events)
      .where(and(eq(events.shopId, shopId), visit, sql`${events.createdAt} >= ${start.toISOString()}::timestamptz`))
      .groupBy(dayCol),
    db
      .select({ day: sql<string>`to_char((${cards.createdAt} at time zone 'UTC')::date, 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
      .from(cards)
      .where(and(liveCards(shopId), sql`${cards.createdAt} >= ${start.toISOString()}::timestamptz`))
      .groupBy(sql`1`),
    db
      .select({
        visits: sql<number>`coalesce(sum(case when ${visit} then ${events.delta} else 0 end), 0)::int`,
        redeemed: sql<number>`count(*) filter (where ${events.type} = 'redeem')::int`,
      })
      .from(events)
      .where(and(eq(events.shopId, shopId), sql`${events.createdAt} >= ${prevStart}::timestamptz`, sql`${events.createdAt} < ${start.toISOString()}::timestamptz`)),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(cards)
      .where(and(liveCards(shopId), sql`${cards.createdAt} >= ${prevStart}::timestamptz`, sql`${cards.createdAt} < ${start.toISOString()}::timestamptz`)),
    db.select({ waiting: sql<number>`coalesce(sum(jsonb_array_length(${cards.pendingRewards})), 0)::int` }).from(cards).where(liveCards(shopId)),
    db.select({ stamps: cards.stamps, n: sql<number>`count(*)::int` }).from(cards).where(liveCards(shopId)).groupBy(cards.stamps),
    db.select({ stampsRequired: shops.stampsRequired }).from(shops).where(eq(shops.id, shopId)),
  ]);

  const visitsBy = new Map(visitRows.map((r) => [r.day, Number(r.n)]));
  const joinedBy = new Map(joinRows.map((r) => [r.day, Number(r.n)]));
  const days: DayPoint[] = [];
  for (let i = 0; i < windowDays; i++) {
    const day = new Date(start.getTime() + i * DAY).toISOString().slice(0, 10);
    days.push({ day, visits: Math.max(0, visitsBy.get(day) ?? 0), joined: joinedBy.get(day) ?? 0 });
  }
  const stampsRequired = shop?.stampsRequired ?? 10;
  const progress = Array.from({ length: stampsRequired }, () => 0);
  for (const r of progressRows) progress[Math.min(Math.max(r.stamps, 0), stampsRequired - 1)] += Number(r.n);

  return {
    days,
    visitsPrev: prev?.visits ?? 0,
    joinedPrev: prevJoin?.n ?? 0,
    redeemedPrev: prev?.redeemed ?? 0,
    rewardsWaiting: cardAgg?.waiting ?? 0,
    progress,
    stampsRequired,
  };
}

export type StampFlag = { cardId: string; firstName: string | null; shortCode: string; day: string; stamps: number };
/** Stamps on one card in one day at or above this are worth an owner's look. */
export const UNUSUAL_STAMPS_PER_DAY = 3;

/**
 * Cards that got an unusual number of stamps in one day lately (a barista stamping a friend's card,
 * a shared card code). Undos are netted out. Newest first.
 */
export async function unusualStamping(db: DbOrTx, shopId: string, now: Date = new Date(), days = 14): Promise<StampFlag[]> {
  const since = new Date(now.getTime() - days * DAY).toISOString();
  const dayCol = sql<string>`to_char((${events.createdAt} at time zone 'UTC')::date, 'YYYY-MM-DD')`;
  const visit = sql`(${events.type} = 'stamp' or (${events.type} = 'adjust' and ${events.note} like ${UNDO_NOTE + "%"}))`;
  const rows = await db
    .select({ cardId: cards.id, firstName: cards.firstName, shortCode: cards.shortCode, day: dayCol, stamps: sql<number>`sum(${events.delta})::int` })
    .from(events)
    .innerJoin(cards, eq(cards.id, events.cardId))
    .where(and(eq(events.shopId, shopId), visit, sql`${events.createdAt} >= ${since}::timestamptz`))
    .groupBy(cards.id, cards.firstName, cards.shortCode, dayCol)
    .having(sql`sum(${events.delta}) >= ${UNUSUAL_STAMPS_PER_DAY}`)
    .orderBy(desc(dayCol))
    .limit(10);
  return rows.map((r) => ({ ...r, stamps: Number(r.stamps) }));
}
