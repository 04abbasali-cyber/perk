import { describe, expect, it } from "vitest";
import { cardQrIsCurrent, cardQrValue, parseCardQr, signCardCookie, signOpenToken, verifyCardCookie, verifyOpenToken, OPEN_LINK_TTL_MS } from "@/lib/security/card-tokens";

const id = "11111111-2222-3333-4444-555555555555";
const other = "99999999-2222-3333-4444-555555555555";

describe("card cookie", () => {
  it("round-trips and rejects bare or swapped ids", () => {
    expect(verifyCardCookie(signCardCookie(id))).toBe(id);
    expect(verifyCardCookie(id)).toBeNull();
    const [, sig] = signCardCookie(id).split(".");
    expect(verifyCardCookie(`${other}.${sig}`)).toBeNull();
    expect(verifyCardCookie(undefined)).toBeNull();
  });
});

describe("card QR", () => {
  const card = { id, shortCode: "ABCD2345", lastStampedAt: new Date("2026-12-01T10:00:00Z") };
  it("is current until the card is stamped again", () => {
    const qr = parseCardQr(cardQrValue(card))!;
    expect(qr.shortCode).toBe("ABCD2345");
    expect(cardQrIsCurrent(card, qr.sig)).toBe(true);
    expect(cardQrIsCurrent({ ...card, lastStampedAt: new Date("2026-12-02T10:00:00Z") }, qr.sig)).toBe(false);
    expect(cardQrIsCurrent({ ...card, id: other }, qr.sig)).toBe(false);
  });
  it("ignores text that isn't a card QR", () => {
    expect(parseCardQr(id)).toBeNull();
    expect(parseCardQr("ABCD2345")).toBeNull();
    expect(parseCardQr("PL1.ABCD2345")).toBeNull();
  });
});

describe("open link", () => {
  it("works for its card until it expires", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    const t = signOpenToken(id, "a@x.test", now);
    expect(verifyOpenToken(id, "a@x.test", t, now)).not.toBeNull();
    expect(verifyOpenToken(other, "a@x.test", t, now)).toBeNull();
    expect(verifyOpenToken(id, "b@x.test", t, now)).toBeNull();
    expect(verifyOpenToken(id, "a@x.test", t, new Date(now.getTime() + OPEN_LINK_TTL_MS + 1))).toBeNull();
    expect(verifyOpenToken(id, "a@x.test", t.replace(/^\d+/, String(now.getTime() + 9 * OPEN_LINK_TTL_MS)), now)).toBeNull();
  });
});
