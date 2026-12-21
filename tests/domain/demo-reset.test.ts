import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestDb } from "../helpers/db";
import { createShopForOwner } from "@/lib/db/queries/shops";
import { adjustStamps, createCard, resetCard } from "@/lib/domain/cards";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { t = await createTestDb(); });
afterAll(async () => { await t.close(); });

describe("resetCard", () => {
  it("clears stamps and banked rewards and logs the change", async () => {
    const shop = await createShopForOwner(t.db, "demo@x.y", { name: "Demo", slug: "demo-reset", stampsRequired: 3, rewardText: "Any drink" });
    const { card } = await createCard(t.db, shop.id);
    await adjustStamps(t.db, shop.id, card.id, 4, "seed", { source: "owner_adjust" });
    const r = await resetCard(t.db, shop.id, card.id, { source: "system", actor: "demo" });
    expect(r.card.stamps).toBe(0);
    expect(r.card.pendingRewards).toEqual([]);
    expect(r.card.lastStampedAt).toBeNull();
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ type: "adjust", delta: -1, note: "Demo reset" });
  });
});
