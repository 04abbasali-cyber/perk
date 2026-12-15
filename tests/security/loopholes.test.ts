import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestDb } from "../helpers/db";
import { cardPassLink, passLinkKeyIsCurrent } from "@/lib/security/card-tokens";
import { signCounterToken, signScanToken, verifyCounterToken, verifyShopScan, COUNTER_TOKEN_MS } from "@/lib/security/hmac";
import { STAFF_PIN_SHOP_LIMIT, checkRateLimit, isRateLimited, pruneRateLimits, staffPinFailKey } from "@/lib/security/rate-limit";
import { createShopForOwner } from "@/lib/db/queries/shops";
import { createCard, stampCard } from "@/lib/domain/cards";
import { unusualStamping } from "@/lib/db/queries/insights";

let t: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { t = await createTestDb(); });
afterAll(async () => { await t.close(); });

const id = "11111111-2222-3333-4444-555555555555";

describe("pass link", () => {
  const card = { id, lastStampedAt: new Date("2026-12-01T10:00:00Z") };
  it("opens the card until the next stamp", () => {
    const key = new URL(cardPassLink("https://x.test", "cafe", card)).searchParams.get("k")!;
    expect(passLinkKeyIsCurrent(card, key)).toBe(true);
    expect(passLinkKeyIsCurrent({ ...card, lastStampedAt: new Date("2026-12-02T10:00:00Z") }, key)).toBe(false);
    expect(passLinkKeyIsCurrent({ ...card, id: "99999999-2222-3333-4444-555555555555" }, key)).toBe(false);
    expect(passLinkKeyIsCurrent(card, "nope")).toBe(false);
  });
});

describe("counter screen code", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  it("works for about a minute, then expires", () => {
    const tok = signCounterToken("s", "cafe", now);
    expect(verifyCounterToken("s", "cafe", tok, now)).toBe(true);
    expect(verifyCounterToken("s", "cafe", tok, new Date(now.getTime() + 2 * COUNTER_TOKEN_MS))).toBe(true);
    expect(verifyCounterToken("s", "cafe", tok, new Date(now.getTime() + 4 * COUNTER_TOKEN_MS))).toBe(false);
    expect(verifyCounterToken("s", "other", tok, now)).toBe(false);
    expect(verifyCounterToken("s2", "cafe", tok, now)).toBe(false);
  });
  it("screen mode refuses the old printed QR", () => {
    const printed = signScanToken("s", "cafe");
    expect(verifyShopScan({ slug: "cafe", qrSecret: "s", counterQr: "printed" }, printed, now)).toBe(true);
    expect(verifyShopScan({ slug: "cafe", qrSecret: "s", counterQr: "screen" }, printed, now)).toBe(false);
    expect(verifyShopScan({ slug: "cafe", qrSecret: "s", counterQr: "screen" }, signCounterToken("s", "cafe", now), now)).toBe(true);
  });
});

describe("staff PIN lock", () => {
  it("locks a café after too many wrong PINs from anywhere", async () => {
    const key = staffPinFailKey("shop-a");
    const now = new Date();
    expect(await isRateLimited(t.db, key, STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs, now)).toBe(false);
    for (let i = 0; i < STAFF_PIN_SHOP_LIMIT.limit; i++) await checkRateLimit(t.db, key, STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs, now);
    expect(await isRateLimited(t.db, key, STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs, now)).toBe(true);
    const later = new Date(now.getTime() + STAFF_PIN_SHOP_LIMIT.windowMs + 1000);
    expect(await isRateLimited(t.db, key, STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs, later)).toBe(false);
    await pruneRateLimits(t.db, 0, later);
    expect(await isRateLimited(t.db, key, STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs, now)).toBe(false);
  });
});

describe("unusual stamping", () => {
  it("flags a card stamped 3+ times in a day", async () => {
    const shop = await createShopForOwner(t.db, "flag@x.y", { name: "Flag", slug: "flag", stampsRequired: 10 });
    const { card: busy } = await createCard(t.db, shop.id);
    const { card: normal } = await createCard(t.db, shop.id);
    const base = new Date();
    base.setUTCHours(9, 0, 0, 0);
    for (let i = 0; i < 3; i++) await stampCard(t.db, shop.id, busy.id, { source: "barista_scan" }, new Date(base.getTime() + i * 60 * 60_000), { confirmRecent: true });
    await stampCard(t.db, shop.id, normal.id, { source: "barista_scan" }, base, { confirmRecent: true });
    const flags = await unusualStamping(t.db, shop.id, new Date(base.getTime() + 4 * 60 * 60_000));
    expect(flags.map((f) => [f.cardId, f.stamps])).toEqual([[busy.id, 3]]);
  });
});
