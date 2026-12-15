import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { confirmTestEmail, createTestDb } from "../helpers/db";
import { createShopForOwner } from "@/lib/db/queries/shops";
import { createCard, stampCard, undoLastStamp, searchCardsByName, adjustStamps, redeemReward, UNDO_WINDOW_MS } from "@/lib/domain/cards";
import { NothingToUndo, RecentlyStamped } from "@/lib/domain/errors";
import { getInsights } from "@/lib/db/queries/insights";
import { cards } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { t = await createTestDb(); });
afterAll(async () => { await t.close(); });

const staff = { source: "barista_scan" as const, actor: "staff" };
const MIN = 60_000;

describe("staff undo", () => {
  it("takes back a plain stamp and rewinds last stamped", async () => {
    const shop = await createShopForOwner(t.db, "u1@x.y", { name: "U1", slug: "undo-one", stampsRequired: 5 });
    const { card } = await createCard(t.db, shop.id);
    const t0 = new Date(Date.now() - 30 * MIN);
    await stampCard(t.db, shop.id, card.id, staff, t0);
    const t1 = new Date();
    await stampCard(t.db, shop.id, card.id, staff, t1, { confirmRecent: true });
    const r = await undoLastStamp(t.db, shop.id, card.id, staff, new Date(t1.getTime() + 10_000));
    expect(r.card.stamps).toBe(1);
    expect(r.card.lastStampedAt?.getTime()).toBe(t0.getTime());
    expect((await getInsights(t.db, shop.id)).visits30d).toBe(1);
    // Only the latest stamp, once.
    await expect(undoLastStamp(t.db, shop.id, card.id, staff, new Date(t1.getTime() + 20_000))).rejects.toBeInstanceOf(NothingToUndo);
  });

  it("un-banks a final reward and puts the card back one short", async () => {
    const shop = await createShopForOwner(t.db, "u2@x.y", { name: "U2", slug: "undo-two", stampsRequired: 3, rewardText: "Free latte" });
    const { card } = await createCard(t.db, shop.id);
    await adjustStamps(t.db, shop.id, card.id, 2, "seed", { source: "owner_adjust" });
    const now = new Date();
    const s = await stampCard(t.db, shop.id, card.id, staff, now);
    expect(s.card.pendingRewards).toEqual(["Free latte"]);
    const r = await undoLastStamp(t.db, shop.id, card.id, staff, new Date(now.getTime() + 1000));
    expect(r.card.stamps).toBe(2);
    expect(r.card.pendingRewards).toEqual([]);
  });

  it("refuses after the window, after a redeem, and for customer self-scans", async () => {
    const shop = await createShopForOwner(t.db, "u3@x.y", { name: "U3", slug: "undo-three", stampsRequired: 2 });
    const { card } = await createCard(t.db, shop.id);
    const now = new Date();
    await stampCard(t.db, shop.id, card.id, staff, now);
    await expect(undoLastStamp(t.db, shop.id, card.id, staff, new Date(now.getTime() + UNDO_WINDOW_MS + 1))).rejects.toBeInstanceOf(NothingToUndo);

    await stampCard(t.db, shop.id, card.id, staff, new Date(now.getTime() + 20 * MIN));
    await confirmTestEmail(t.db, card.id);
    await redeemReward(t.db, shop.id, card.id, staff, new Date(now.getTime() + 20 * MIN + 1000));
    await expect(undoLastStamp(t.db, shop.id, card.id, staff, new Date(now.getTime() + 20 * MIN + 2000))).rejects.toBeInstanceOf(NothingToUndo);

    const { card: self } = await createCard(t.db, shop.id);
    await stampCard(t.db, shop.id, self.id, { source: "customer_scan" }, now);
    await expect(undoLastStamp(t.db, shop.id, self.id, staff, new Date(now.getTime() + 1000))).rejects.toBeInstanceOf(NothingToUndo);
  });
});

describe("repeat stamp confirm", () => {
  it("asks before a second staff stamp within ten minutes, unless confirmed", async () => {
    const shop = await createShopForOwner(t.db, "r1@x.y", { name: "R1", slug: "repeat-one" });
    const { card } = await createCard(t.db, shop.id);
    const now = new Date();
    await stampCard(t.db, shop.id, card.id, staff, now, { confirmRecent: false });
    await expect(stampCard(t.db, shop.id, card.id, staff, new Date(now.getTime() + 3 * MIN), { confirmRecent: false })).rejects.toBeInstanceOf(RecentlyStamped);
    const ok = await stampCard(t.db, shop.id, card.id, staff, new Date(now.getTime() + 3 * MIN), { confirmRecent: true });
    expect(ok.card.stamps).toBe(2);
    const later = await stampCard(t.db, shop.id, card.id, staff, new Date(now.getTime() + 20 * MIN), { confirmRecent: false });
    expect(later.card.stamps).toBe(3);
  });
});

describe("name search", () => {
  it("matches first-name prefixes within one shop only", async () => {
    const a = await createShopForOwner(t.db, "n1@x.y", { name: "N1", slug: "names-one" });
    const b = await createShopForOwner(t.db, "n2@x.y", { name: "N2", slug: "names-two" });
    for (const [shop, name] of [[a, "Maya"], [a, "Mayank"], [a, "Liam"], [b, "Maya"]] as const) {
      const { card } = await createCard(t.db, shop.id);
      await t.db.update(cards).set({ firstName: name }).where(eq(cards.id, card.id));
    }
    expect((await searchCardsByName(t.db, a.id, "may")).map((c) => c.firstName).sort()).toEqual(["Maya", "Mayank"]);
    expect(await searchCardsByName(t.db, a.id, "m")).toEqual([]);
    expect(await searchCardsByName(t.db, a.id, "%")).toEqual([]);
  });
});
