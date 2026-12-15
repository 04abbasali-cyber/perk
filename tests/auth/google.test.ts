import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createTestDb, fakeShop } from "../helpers/db";
import { cards, shops, type Shop } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { joinCard, createInstantCard } from "@/lib/domain/cards";
import { consentWording } from "@/lib/domain/consent";
import { getCard } from "@/lib/db/queries/cards";
import { applyGoogleIntent } from "@/lib/domain/google-cards";
import { exchangeGoogleCode, googleAuthUrl, readGoogleState, signGoogleState, GoogleSignInFailed } from "@/lib/auth/google-customer";
import { googleSignInEnabled } from "@/lib/auth/providers";
import { claimDraft, getDraft, saveDraft } from "@/lib/db/queries/drafts";
import type { ShopDraftData } from "@/lib/db/schema";

const SECRET = "test-secret";
const wording = { terms: consentWording("terms", "Test"), marketing: consentWording("marketing", "Test") };

function idToken(claims: Record<string, unknown>): string {
  const b = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b({ alg: "RS256" })}.${b(claims)}.sig`;
}
function fakeFetch(claims: Record<string, unknown>, ok = true): typeof fetch {
  return (async () => new Response(JSON.stringify({ id_token: idToken(claims) }), { status: ok ? 200 : 400 })) as unknown as typeof fetch;
}
const good = { iss: "https://accounts.google.com", aud: "cid", exp: Math.floor(Date.now() / 1000) + 600, email: "Mo@Gmail.com", email_verified: true, given_name: "Mo" };

describe("Google sign-in switches", () => {
  it("shows only with both OAuth values", () => {
    expect(googleSignInEnabled({ AUTH_GOOGLE_ID: "a", AUTH_GOOGLE_SECRET: "b" })).toBe(true);
    expect(googleSignInEnabled({ AUTH_GOOGLE_ID: "a", AUTH_GOOGLE_SECRET: undefined })).toBe(false);
  });
});

describe("customer Google state", () => {
  it("round-trips with the right nonce and refuses anything else", () => {
    const s = signGoogleState({ do: "join", slug: "maple", platform: "apple" }, "n1", SECRET);
    expect(readGoogleState(s, "n1", SECRET)).toEqual({ do: "join", slug: "maple", platform: "apple" });
    expect(readGoogleState(s, "n2", SECRET)).toBeNull();
    expect(readGoogleState(s, undefined, SECRET)).toBeNull();
    const [body, sig] = s.split(".");
    const forged = Buffer.from(JSON.stringify({ do: "open", slug: "maple", card: "x" })).toString("base64url");
    expect(readGoogleState(`${forged}.${sig}`, "n1", SECRET)).toBeNull();
    expect(readGoogleState(`${body}.${sig}.x`, "n1", SECRET)).toBeNull();
  });

  it("asks Google for email and profile, back to the one callback", () => {
    const u = new URL(googleAuthUrl({ clientId: "cid", appUrl: "https://app.test", state: "s" }));
    expect(u.searchParams.get("redirect_uri")).toBe("https://app.test/api/customer/google/callback");
    expect(u.searchParams.get("scope")).toBe("openid email profile");
  });
});

describe("exchangeGoogleCode", () => {
  const ex = (claims: Record<string, unknown>, ok = true) => exchangeGoogleCode({ code: "c", clientId: "cid", clientSecret: "s", appUrl: "https://app.test", fetchImpl: fakeFetch(claims, ok) });
  it("returns the verified, lower-cased email and first name", async () => {
    expect(await ex(good)).toEqual({ email: "mo@gmail.com", firstName: "Mo" });
  });
  it("refuses unverified email, wrong audience, wrong issuer, expiry and a failed exchange", async () => {
    await expect(ex({ ...good, email_verified: false })).rejects.toThrow(GoogleSignInFailed);
    await expect(ex({ ...good, aud: "other" })).rejects.toThrow(GoogleSignInFailed);
    await expect(ex({ ...good, iss: "https://evil.test" })).rejects.toThrow(GoogleSignInFailed);
    await expect(ex({ ...good, exp: 1 })).rejects.toThrow(GoogleSignInFailed);
    await expect(ex(good, false)).rejects.toThrow(GoogleSignInFailed);
  });
});

describe("applyGoogleIntent", () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let shop: Shop;
  beforeAll(async () => {
    t = await createTestDb();
    [shop] = await t.db.insert(shops).values(fakeShop({ slug: "g", welcomeStamps: 2 })).returning();
  });
  afterAll(async () => { await t.close(); });

  it("join: makes a card with the Google name and releases the welcome stamps at once", async () => {
    const out = await applyGoogleIntent(t.db, shop, { do: "join", slug: "g" }, { email: "new@gmail.com", firstName: "Nia" }, null, wording);
    expect(out).toMatchObject({ hold: true, granted: 2 });
    const card = await getCard(t.db, shop.id, out.cardId);
    expect(card).toMatchObject({ firstName: "Nia", email: "new@gmail.com", stamps: 2, pendingWelcomeStamps: 0 });
    expect(card?.emailConfirmedAt).not.toBeNull();
  });

  it("join: an email that already has a card opens that card (Google proved it's theirs)", async () => {
    const r = await joinCard(t.db, shop.id, { firstName: "Old", email: "old@gmail.com", marketingOptIn: false, wording });
    const out = await applyGoogleIntent(t.db, shop, { do: "join", slug: "g" }, { email: "old@gmail.com", firstName: "Old" }, null, wording);
    expect(out.cardId).toBe(r.card.id);
    expect(out.hold).toBe(true);
  });

  it("finish: fills in a wallet card's email and releases its stamps; a taken email opens that card instead", async () => {
    const instant = await createInstantCard(t.db, shop.id, wording.terms);
    const out = await applyGoogleIntent(t.db, shop, { do: "finish", slug: "g", card: instant.id }, { email: "fin@gmail.com", firstName: "Fin" }, instant.id, wording);
    expect(out).toMatchObject({ cardId: instant.id, hold: true });
    expect(await getCard(t.db, shop.id, instant.id)).toMatchObject({ email: "fin@gmail.com", firstName: "Fin" });

    const other = await createInstantCard(t.db, shop.id, wording.terms);
    const taken = await applyGoogleIntent(t.db, shop, { do: "finish", slug: "g", card: other.id }, { email: "fin@gmail.com", firstName: "Fin" }, other.id, wording);
    expect(taken).toMatchObject({ cardId: instant.id, hold: true, notice: "taken" });
  });

  it("finish: a page from before a merge fills in the card the stamps went to", async () => {
    const kept = await createInstantCard(t.db, shop.id, wording.terms);
    const dup = await createInstantCard(t.db, shop.id, wording.terms);
    await t.db.update(cards).set({ mergedIntoId: kept.id }).where(eq(cards.id, dup.id));
    const out = await applyGoogleIntent(t.db, shop, { do: "finish", slug: "g", card: dup.id }, { email: "merged@gmail.com", firstName: "Mo" }, dup.id, wording);
    expect(out).toMatchObject({ cardId: kept.id, hold: true, granted: 2 });
    expect(await getCard(t.db, shop.id, kept.id)).toMatchObject({ email: "merged@gmail.com", stamps: 2 });
    expect((await getCard(t.db, shop.id, dup.id))?.email).toBeNull();
    // Kept card already saved to another address: open it, never overwrite.
    const again = await applyGoogleIntent(t.db, shop, { do: "finish", slug: "g", card: dup.id }, { email: "else@gmail.com", firstName: "Mo" }, dup.id, wording);
    expect(again).toMatchObject({ cardId: kept.id, hold: true, granted: 0 });
    expect((await getCard(t.db, shop.id, kept.id))?.email).toBe("merged@gmail.com");
  });

  it("finish: refuses a card this browser doesn't hold", async () => {
    const instant = await createInstantCard(t.db, shop.id, wording.terms);
    const out = await applyGoogleIntent(t.db, shop, { do: "finish", slug: "g", card: instant.id }, { email: "x@gmail.com", firstName: null }, null, wording);
    expect(out).toMatchObject({ hold: false, notice: "lost" });
  });

  it("open: only the card's own email opens it here", async () => {
    const r = await joinCard(t.db, shop.id, { firstName: "Ann", email: "ann@gmail.com", marketingOptIn: false, wording });
    const wrong = await applyGoogleIntent(t.db, shop, { do: "open", slug: "g", card: r.card.id }, { email: "eve@gmail.com", firstName: "Eve" }, null, wording);
    expect(wrong).toMatchObject({ hold: false, notice: "mismatch" });
    const right = await applyGoogleIntent(t.db, shop, { do: "open", slug: "g", card: r.card.id }, { email: "ann@gmail.com", firstName: "Ann" }, null, wording);
    expect(right).toMatchObject({ cardId: r.card.id, hold: true, granted: 2 });
  });
});

describe("claimDraft", () => {
  const draft: ShopDraftData = { name: "Rosewood", brandColor: "#3f5a2f", stampStyle: "heart", stampsRequired: 8, rewardText: "A free latte", welcomeStamps: 1, slug: "rosewood", stampMode: "barista" };
  it("moves a design saved before Google sign-in onto the owner's email", async () => {
    const { db } = await createTestDb();
    await saveDraft(db, "pending:abc", draft);
    expect(await claimDraft(db, "pending:abc", "Owner@Gmail.com")).toBe(true);
    expect((await getDraft(db, "owner@gmail.com"))?.name).toBe("Rosewood");
    expect(await getDraft(db, "pending:abc")).toBeNull();
    expect(await claimDraft(db, "someone@else.com", "owner@gmail.com")).toBe(false);
  });
});
