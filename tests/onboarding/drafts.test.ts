import { describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/db";
import { deleteDraft, DRAFT_TTL_MS, getDraft, isSlugTaken, saveDraft } from "@/lib/db/queries/drafts";
import { createShopForOwner } from "@/lib/db/queries/shops";
import type { ShopDraftData } from "@/lib/db/schema";

const draft: ShopDraftData = { name: "Rosewood", brandColor: "#3f5a2f", stampStyle: "heart", stampsRequired: 8, rewardText: "A free latte", welcomeStamps: 1, slug: "rosewood", stampMode: "barista" };

describe("shop drafts", () => {
  it("saves by email, case-insensitively, and overwrites on resave", async () => {
    const { db } = await createTestDb();
    await saveDraft(db, "Owner@Rosewood.test", draft);
    await saveDraft(db, "owner@rosewood.test", { ...draft, stampsRequired: 10 });
    expect((await getDraft(db, "OWNER@rosewood.test"))?.stampsRequired).toBe(10);
    await deleteDraft(db, "owner@rosewood.test");
    expect(await getDraft(db, "owner@rosewood.test")).toBeNull();
  });

  it("ignores drafts older than the TTL and prunes them on the next save", async () => {
    const { db } = await createTestDb();
    const old = new Date(Date.now() - DRAFT_TTL_MS - 60_000);
    await saveDraft(db, "old@x.test", draft, old);
    expect(await getDraft(db, "old@x.test")).toBeNull();
    await saveDraft(db, "new@x.test", draft);
    expect(await getDraft(db, "old@x.test", old)).toBeNull();
  });

  it("reports taken slugs", async () => {
    const { db } = await createTestDb();
    expect(await isSlugTaken(db, "rosewood")).toBe(false);
    await createShopForOwner(db, "a@x.test", { name: "Rosewood", brandColor: "#3f5a2f", stampsRequired: 8, rewardText: "Latte", stampMode: "barista", customerScanCooldownMin: 15, slug: "rosewood" });
    expect(await isSlugTaken(db, "Rosewood")).toBe(true);
  });
});
