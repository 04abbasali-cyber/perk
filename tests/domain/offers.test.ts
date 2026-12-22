import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { desc, eq } from "drizzle-orm";
import { confirmTestEmail, createTestDb } from "../helpers/db";
import { createShopForOwner } from "@/lib/db/queries/shops";
import { getInsights } from "@/lib/db/queries/insights";
import { createCard, createInstantCard, foldGuestInto, stampCard, undoLastStamp } from "@/lib/domain/cards";
import { closeExpiredOffers, endOffer, giveExtra, listOffers, liveOffer, offerAudience, offerQuota, parseOffer, sendOffer, setOffersOptIn, OfferRefused, type OfferInput } from "@/lib/domain/offers";
import { offerLine } from "@/lib/domain/offer-text";
import { cards, consents } from "@/lib/db/schema";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { t = await createTestDb(); });
afterAll(async () => { await t.close(); });

const staff = { source: "barista_scan" as const, actor: "staff" };
const DAY = 86_400_000;
const NOW = new Date("2026-12-22T15:00:00Z");
const at = (ms: number) => new Date(NOW.getTime() + ms);
const double: OfferInput = { kind: "double", text: "Double stamps", endsOn: "2026-12-26", endsAt: new Date("2026-12-27T04:59:59Z") };
const extra: OfferInput = { ...double, kind: "extra", text: "Free cookie with any latte" };

let n = 0;
async function setup(opts: { stampsRequired?: number; optIn?: boolean } = {}) {
  const shop = await createShopForOwner(t.db, `o${++n}@x.y`, { name: `Shop ${n}`, slug: `offers-${n}`, stampsRequired: opts.stampsRequired ?? 10, rewardText: "Free latte" });
  const { card } = await createCard(t.db, shop.id);
  if (opts.optIn !== false) await setOffersOptIn(t.db, shop.id, card.id, true, "yes please", at(-DAY));
  const fresh = async () => (await t.db.select().from(cards).where(eq(cards.id, card.id)))[0];
  return { shop, id: card.id, fresh };
}

describe("turning offers on", () => {
  it("is off by default, and logs every change with the wording", async () => {
    const { shop, id, fresh } = await setup({ optIn: false });
    expect((await fresh()).offersOptIn).toBe(false);
    await setOffersOptIn(t.db, shop.id, id, true, "wording A");
    await setOffersOptIn(t.db, shop.id, id, true, "wording A"); // a second tap changes nothing
    await setOffersOptIn(t.db, shop.id, id, false, "wording A");
    const log = await t.db.select().from(consents).where(eq(consents.cardId, id)).orderBy(desc(consents.id));
    expect(log.map((c) => [c.kind, c.granted, c.wording])).toEqual([["wallet_offers", false, "wording A"], ["wallet_offers", true, "wording A"]]);
    expect(await offerAudience(t.db, shop.id)).toBe(0);
  });

  it("moves to the kept card when a guest card is folded in", async () => {
    const { shop, id, fresh } = await setup({ optIn: false });
    await confirmTestEmail(t.db, id);
    const guest = await createInstantCard(t.db, shop.id, "terms");
    await setOffersOptIn(t.db, shop.id, guest.id, true, "guest said yes");
    await foldGuestInto(t.db, shop.id, guest.id, id);
    expect((await fresh()).offersOptIn).toBe(true);
    expect(await t.db.select().from(consents).where(eq(consents.cardId, id))).toMatchObject([{ kind: "wallet_offers", granted: true, wording: "guest said yes" }]);
    expect(await offerAudience(t.db, shop.id)).toBe(1);
  });
});

describe("sending", () => {
  it("reaches only opted-in cards of that shop, and marks them changed so phones re-fetch", async () => {
    const a = await setup();
    const out = (await createCard(t.db, a.shop.id)).card;
    const other = await setup();
    const offer = await sendOffer(t.db, a.shop.id, double, NOW);
    expect(offer.recipients).toBe(1);
    expect((await a.fresh()).updatedAt).toEqual(NOW);
    expect((await liveOffer(t.db, await a.fresh(), NOW))?.id).toBe(offer.id);
    expect(await liveOffer(t.db, out, NOW)).toBeNull();
    expect(await liveOffer(t.db, await other.fresh(), NOW)).toBeNull();
  });

  it("runs one at a time, two in 30 days, ended ones included", async () => {
    const { shop } = await setup();
    const first = await sendOffer(t.db, shop.id, double, NOW);
    await expect(sendOffer(t.db, shop.id, extra, at(1000))).rejects.toThrow("already have an offer running");
    await endOffer(t.db, shop.id, first.id, at(2000));
    await sendOffer(t.db, shop.id, extra, at(DAY));
    const later = at(6 * DAY);
    expect(await offerQuota(t.db, shop.id, later)).toEqual({ left: 0, nextAt: at(30 * DAY) });
    await expect(sendOffer(t.db, shop.id, { ...double, endsAt: at(9 * DAY) }, later)).rejects.toThrow("limit");
    expect((await offerQuota(t.db, shop.id, at(30 * DAY + 1))).left).toBe(1);
  });

  it("refuses with no one to send to, without using up an offer", async () => {
    const { shop } = await setup({ optIn: false });
    await expect(sendOffer(t.db, shop.id, double, NOW)).rejects.toBeInstanceOf(OfferRefused);
    expect((await offerQuota(t.db, shop.id, NOW)).left).toBe(2);
  });

  it("can't be ended by another shop", async () => {
    const a = await setup();
    const b = await setup();
    const offer = await sendOffer(t.db, a.shop.id, double, NOW);
    expect(await endOffer(t.db, b.shop.id, offer.id, NOW)).toBeNull();
    expect(await liveOffer(t.db, await a.fresh(), NOW)).not.toBeNull();
  });

  it("stops at the end of the last day, and the daily job closes it once", async () => {
    const { shop, fresh } = await setup();
    const offer = await sendOffer(t.db, shop.id, double, NOW);
    const after = new Date(double.endsAt.getTime() + 1);
    expect(await liveOffer(t.db, await fresh(), double.endsAt)).toBeNull();
    expect((await closeExpiredOffers(t.db, after)).map((o) => o.id)).toContain(offer.id);
    expect((await fresh()).updatedAt).toEqual(after);
    expect((await closeExpiredOffers(t.db, after)).map((o) => o.id)).not.toContain(offer.id);
  });
});

describe("double stamps", () => {
  it("adds two stamps, counts one visit, and undo takes both back", async () => {
    const { shop, id } = await setup();
    await sendOffer(t.db, shop.id, double, NOW);
    const s = await stampCard(t.db, shop.id, id, staff, NOW);
    expect([s.card.stamps, s.doubled]).toEqual([2, true]);
    expect((await getInsights(t.db, shop.id, at(1000))).visits30d).toBe(1);
    expect((await listOffers(t.db, shop.id))[0].used).toBe(1);
    const u = await undoLastStamp(t.db, shop.id, id, staff, at(5000));
    expect(u.card.stamps).toBe(0);
    expect((await getInsights(t.db, shop.id, at(6000))).visits30d).toBe(0);
    expect((await listOffers(t.db, shop.id))[0].used).toBe(0);
  });

  it("carries the second stamp past a reward, and undo puts the card back", async () => {
    const { shop, id } = await setup({ stampsRequired: 3 });
    const early = at(-2 * DAY);
    await stampCard(t.db, shop.id, id, staff, early);
    await stampCard(t.db, shop.id, id, staff, new Date(early.getTime() + 60_000));
    await sendOffer(t.db, shop.id, double, NOW);
    const s = await stampCard(t.db, shop.id, id, staff, NOW);
    expect([s.card.stamps, s.card.pendingRewards, s.rewardsEarned]).toEqual([1, ["Free latte"], ["Free latte"]]);
    const u = await undoLastStamp(t.db, shop.id, id, staff, at(5000));
    expect([u.card.stamps, u.card.pendingRewards]).toEqual([2, []]);
  });

  it("undoes a double that lands exactly on the reward", async () => {
    const { shop, id } = await setup({ stampsRequired: 3 });
    await stampCard(t.db, shop.id, id, staff, at(-2 * DAY));
    await sendOffer(t.db, shop.id, double, NOW);
    expect((await stampCard(t.db, shop.id, id, staff, NOW)).card).toMatchObject({ stamps: 0, pendingRewards: ["Free latte"] });
    expect((await undoLastStamp(t.db, shop.id, id, staff, at(5000))).card).toMatchObject({ stamps: 1, pendingRewards: [] });
  });

  it("leaves customers without offers on one stamp", async () => {
    const { shop } = await setup();
    const out = (await createCard(t.db, shop.id)).card;
    await sendOffer(t.db, shop.id, double, NOW);
    expect((await stampCard(t.db, shop.id, out.id, staff, NOW)).card.stamps).toBe(1);
  });
});

describe("a free extra", () => {
  it("needs a claimed card, works once, then leaves the card", async () => {
    const { shop, id, fresh } = await setup();
    await sendOffer(t.db, shop.id, extra, NOW);
    await expect(giveExtra(t.db, shop.id, id, NOW)).rejects.toThrow("add their number");
    await confirmTestEmail(t.db, id);
    expect((await giveExtra(t.db, shop.id, id, NOW)).offer.text).toBe(extra.text);
    expect(await liveOffer(t.db, await fresh(), NOW)).toBeNull();
    await expect(giveExtra(t.db, shop.id, id, NOW)).rejects.toBeInstanceOf(OfferRefused);
    expect((await stampCard(t.db, shop.id, id, staff, NOW)).card.stamps).toBe(1);
  });
});

describe("checking what the owner typed", () => {
  const raw = { kind: "extra", text: "  Free   cookie ", endsOn: "2026-12-26", endsAt: "2026-12-27T04:59:59Z" };
  it("tidies the text and accepts an evening in Canada", () => {
    expect(parseOffer(raw, NOW)).toEqual({ ok: true, data: { kind: "extra", text: "Free cookie", endsOn: "2026-12-26", endsAt: new Date(raw.endsAt) } });
    expect(parseOffer({ ...raw, kind: "double", text: "ignored" }, NOW)).toMatchObject({ data: { text: "Double stamps" } });
  });
  it("rejects empty, long, past, far-off and mismatched days", () => {
    const bad = (o: Partial<typeof raw>) => { const r = parseOffer({ ...raw, ...o }, NOW); return r.ok ? {} : r.errors; };
    expect(bad({ text: " " }).text).toBe("Say what they get.");
    expect(bad({ text: "x".repeat(81) }).text).toContain("80");
    expect(bad({ endsOn: "2026-12-20", endsAt: "2026-12-21T04:59:59Z" }).ends).toContain("passed");
    expect(bad({ endsOn: "2027-03-01", endsAt: "2027-03-02T04:59:59Z" }).ends).toContain("month");
    expect(bad({ endsAt: "2027-01-10T04:59:59Z" }).ends).toBe("Pick the last day.");
    expect(bad({ endsOn: "", endsAt: "" }).ends).toBe("Pick the last day.");
  });
  it("reads as one line", () => {
    expect(offerLine(double)).toBe("Double stamps until Sat 26 Dec.");
    expect(offerLine(extra)).toBe("Free cookie with any latte. Until Sat 26 Dec.");
    expect(offerLine({ ...extra, text: "New menu!" })).toBe("New menu! Until Sat 26 Dec.");
  });
});
