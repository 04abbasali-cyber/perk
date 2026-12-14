/**
 * Seeds "Maple & Bean", a demo café with ~90 days of believable history, for showing the dashboard,
 * scanner and wallet cards to café owners. Safe to re-run: it wipes and rebuilds only this café's cards.
 *
 *   npx tsx scripts/seed-demo.ts [owner-email]
 *
 * The owner email (default owner@maplebean.test) can sign in to see the dashboard. Refuses to touch a
 * non-local database unless you pass --allow-remote.
 */
import "dotenv/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import * as schema from "../lib/db/schema";
import { consentWording } from "../lib/domain/consent";
import { generateShortCode } from "../lib/security/short-code";
import { randomPin, randomToken } from "../lib/security/random";

const args = process.argv.slice(2);
const allowRemote = args.includes("--allow-remote");
const ownerEmail = (args.find((a) => !a.startsWith("--")) ?? "owner@maplebean.test").toLowerCase();
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const host = new URL(url).hostname;
if (!allowRemote && !["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(`Refusing to seed ${host}. Pass --allow-remote if you mean it.`);
  process.exit(1);
}

const SHOP = {
  slug: "maple-bean",
  name: "Maple & Bean",
  brandColor: "#3e2a20",
  rewardText: "Any drink, on us",
  stampsRequired: 10,
  welcomeStamps: 2,
  stampStyle: "cup" as const,
  pattern: "beans" as const,
  stampMode: "barista" as const,
};

const NAMES = ["Maya", "Liam", "Chloé", "Noah", "Priya", "Ethan", "Olivia", "Arjun", "Emma", "Lucas", "Zoe", "Mohammed", "Ava", "Hiroshi", "Sophie", "Jacob", "Isla", "Mateo", "Amira", "Owen", "Léa", "Daniel", "Hannah", "Wei", "Grace", "Samuel", "Nadia", "Ben", "Fatima", "Theo", "Ruby", "Kai", "Elena", "Marcus", "Aisha", "Felix", "Jade", "Omar", "Clara", "Ryan", "Mei", "Nathan", "Sara", "Jonah", "Leila", "Adam", "Iris", "Gabriel", "Yuna", "Tom", "Anika", "Simon", "Rosa", "Ali", "Ivy", "Hugo", "Naomi", "Dev", "Camille", "Eli"];

// Deterministic PRNG so the demo looks the same every run.
let seed = 20261214;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

const DAY = 86_400_000;
const at = (daysAgo: number, hour: number) => {
  const d = new Date(Date.now() - daysAgo * DAY);
  d.setHours(hour, Math.floor(rand() * 60), 0, 0);
  return d.getTime() > Date.now() ? new Date(Date.now() - 60_000) : d;
};

async function main() {
  const sql = postgres(url!, { prepare: false, max: 1 });
  const db = drizzle(sql, { schema });

  await db.transaction(async (tx) => {
    let [shop] = await tx.select().from(schema.shops).where(eq(schema.shops.slug, SHOP.slug));
    if (shop) {
      [shop] = await tx.update(schema.shops).set({ ...SHOP, updatedAt: new Date() }).where(eq(schema.shops.id, shop.id)).returning();
      await tx.delete(schema.cards).where(eq(schema.cards.shopId, shop.id));
    } else {
      [shop] = await tx.insert(schema.shops).values({ ...SHOP, staffPin: randomPin(), qrSecret: randomToken(32) }).returning();
    }
    let [owner] = await tx.select().from(schema.owners).where(eq(schema.owners.email, ownerEmail));
    if (!owner) [owner] = await tx.insert(schema.owners).values({ email: ownerEmail }).returning();
    await tx.insert(schema.shopOwners).values({ shopId: shop.id, ownerId: owner.id }).onConflictDoNothing();

    const usedCodes = new Set<string>();
    let members = 0, stampsTotal = 0, redeemed = 0;
    for (const firstName of NAMES) {
      // Who they are: a daily regular, a weekly visitor, an occasional, or someone who tried it once.
      const kind = pick(["daily", "weekly", "weekly", "occasional", "occasional", "once"] as const);
      const joined = Math.floor(rand() * 88) + 1;
      const gap = { daily: 1.6, weekly: 6, occasional: 14, once: 999 }[kind];
      const driftedAway = kind !== "daily" && rand() < 0.25; // stopped coming a few weeks ago
      const stopAt = driftedAway ? 22 + Math.floor(rand() * 20) : 0;

      const visits: Date[] = [];
      for (let d = joined - gap * (0.4 + rand()); d > stopAt; d -= gap * (0.6 + rand() * 0.8)) visits.push(at(d, 7 + Math.floor(rand() * 9)));
      const createdAt = at(joined, 8);

      let code = generateShortCode();
      while (usedCodes.has(code)) code = generateShortCode();
      usedCodes.add(code);

      // Replay the card: welcome stamps, then one stamp per visit; reward at 10, handed over on a later visit.
      let stamps = SHOP.welcomeStamps;
      let banked = 0;
      const evs: schema.NewEvent[] = [];
      for (const v of visits) {
        if (banked > 0 && rand() < 0.8) {
          evs.push({ shopId: shop.id, cardId: "", type: "redeem", delta: 0, source: "barista_scan", actor: "staff", note: SHOP.rewardText, createdAt: v });
          banked--; redeemed++;
        }
        stamps++;
        stampsTotal++;
        evs.push({ shopId: shop.id, cardId: "", type: "stamp", delta: 1, source: "barista_scan", actor: "staff", createdAt: v });
        if (stamps >= SHOP.stampsRequired) {
          stamps = 0; banked++;
          evs.push({ shopId: shop.id, cardId: "", type: "reward_earned", delta: 0, source: "barista_scan", actor: "staff", note: SHOP.rewardText, createdAt: v });
        }
      }

      const [card] = await tx.insert(schema.cards).values({
        shopId: shop.id,
        shortCode: code,
        appleAuthToken: randomToken(24),
        firstName,
        email: `${firstName.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase()}@example.com`,
        birthMonth: rand() < 0.5 ? 1 + Math.floor(rand() * 12) : null,
        birthDay: null,
        stamps,
        pendingRewards: Array.from({ length: banked }, () => SHOP.rewardText),
        lastStampedAt: visits.at(-1) ?? null,
        createdAt,
        updatedAt: visits.at(-1) ?? createdAt,
      }).returning();
      if (card.birthMonth) await tx.update(schema.cards).set({ birthDay: 1 + Math.floor(rand() * 28) }).where(eq(schema.cards.id, card.id));

      await tx.insert(schema.events).values([
        { shopId: shop.id, cardId: card.id, type: "card_created", delta: 0, source: "system", createdAt },
        { shopId: shop.id, cardId: card.id, type: "adjust", delta: SHOP.welcomeStamps, source: "system", note: "Welcome bonus", createdAt },
        ...evs.map((e) => ({ ...e, cardId: card.id })),
      ]);
      await tx.insert(schema.consents).values([
        { shopId: shop.id, cardId: card.id, kind: "terms", granted: true, wording: consentWording("terms", SHOP.name), createdAt },
        { shopId: shop.id, cardId: card.id, kind: "marketing", granted: rand() < 0.45, wording: consentWording("marketing", SHOP.name), createdAt },
      ]);
      members++;
    }
    console.log(`Seeded ${SHOP.name}: ${members} members, ${stampsTotal} stamps, ${redeemed} free drinks. Owner: ${ownerEmail}. Staff PIN: ${shop.staffPin}`);
  });
  await sql.end();
}

main().catch((e) => { console.error(e); process.exit(1); });
