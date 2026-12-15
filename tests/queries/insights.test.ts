import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { confirmTestEmail, createTestDb } from "../helpers/db";
import { createShopForOwner } from "@/lib/db/queries/shops";
import { createCard, stampCard, redeemReward, adjustStamps } from "@/lib/domain/cards";
import { getInsights, getPulse, oneCoffeeAway, notSeenLately } from "@/lib/db/queries/insights";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { t = await createTestDb(); });
afterAll(async () => { await t.close(); });

const DAY = 86_400_000;
const staff = { source: "barista_scan" as const };

describe("owner insights", () => {
  it("counts members, return visits, stamps and free drinks", async () => {
    const shop = await createShopForOwner(t.db, "i@x.y", { name: "Insight", slug: "insight", stampsRequired: 4 });
    const now = new Date();
    const { card: a } = await createCard(t.db, shop.id);
    const { card: b } = await createCard(t.db, shop.id);
    // a: stamped today (same day as joining), b: stamped tomorrow → came back.
    await stampCard(t.db, shop.id, a.id, staff, now);
    await stampCard(t.db, shop.id, b.id, staff, new Date(now.getTime() + DAY));
    await adjustStamps(t.db, shop.id, b.id, 3, "fix", { source: "owner_adjust" });
    await confirmTestEmail(t.db, b.id);
    await redeemReward(t.db, shop.id, b.id, staff, new Date(now.getTime() + DAY));

    const s = await getInsights(t.db, shop.id, new Date(now.getTime() + DAY));
    expect(s.members).toBe(2);
    expect(s.cameBack).toBe(0.5);
    expect(s.visits30d).toBe(2); // owner adjustments aren't visits
    expect(s.freeDrinks30d).toBe(1);
  });

  it("lists who is one stamp away and who hasn't been in", async () => {
    const shop = await createShopForOwner(t.db, "j@x.y", { name: "Lists", slug: "lists", stampsRequired: 5 });
    const now = new Date();
    const { card: close } = await createCard(t.db, shop.id);
    await adjustStamps(t.db, shop.id, close.id, 4, "seed", { source: "owner_adjust" });
    const { card: gone } = await createCard(t.db, shop.id);
    await stampCard(t.db, shop.id, gone.id, staff, new Date(now.getTime() - 40 * DAY));
    const { card: regular } = await createCard(t.db, shop.id);
    await stampCard(t.db, shop.id, regular.id, staff, now);

    expect((await oneCoffeeAway(t.db, shop.id)).map((r) => r.id)).toEqual([close.id]);
    const away = await notSeenLately(t.db, shop.id, now);
    expect(away.map((r) => r.id)).toEqual([gone.id]);
    expect(away[0].lastSeen).toBeInstanceOf(Date);
  });

  it("has no return rate before anyone joins", async () => {
    const shop = await createShopForOwner(t.db, "k@x.y", { name: "Empty", slug: "empty" });
    expect((await getInsights(t.db, shop.id)).cameBack).toBeNull();
  });

  it("pulse counts rewards waiting from the banked rewards on each card", async () => {
    const shop = await createShopForOwner(t.db, "p@x.y", { name: "Pulse", slug: "pulse", stampsRequired: 3 });
    const { card } = await createCard(t.db, shop.id);
    await adjustStamps(t.db, shop.id, card.id, 6, "two rewards", { source: "owner_adjust" });
    const { card: other } = await createCard(t.db, shop.id);
    await stampCard(t.db, shop.id, other.id, staff);
    const p = await getPulse(t.db, shop.id);
    expect(p.rewardsWaiting).toBe(2);
    expect(p.days).toHaveLength(30);
    expect(p.days.at(-1)!.visits).toBe(1);
    expect(p.progress.reduce((a, b) => a + b, 0)).toBe(2);
  });
});
