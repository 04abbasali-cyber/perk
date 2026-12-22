import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Shop } from "@/lib/db/schema";

const google = vi.hoisted(() => ({ updateGoogleClass: vi.fn(), updateGoogleObjects: vi.fn(), googleWallet: {} }));
const apns = vi.hoisted(() => ({ pushToShopCards: vi.fn() }));
vi.mock("@/lib/wallet/google", () => google);
vi.mock("@/lib/wallet/apns", () => apns);
vi.mock("@/lib/wallet/apple", () => ({ appleWallet: {} }));

import { notifyShopWallets, passContentChanged } from "@/lib/wallet";

const shop = { id: "shop-1", name: "Maple", logoUrl: null, stampStyle: "cup", stampImageUrl: null } as unknown as Shop;

describe("a shop-wide change in Google Wallet", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the class too, so a new stamp icon replaces the logo it stands in for", async () => {
    const after = { ...shop, stampStyle: "leaf" } as Shop;
    expect(passContentChanged(shop, after)).toBe(true);
    await notifyShopWallets(after);
    expect(google.updateGoogleClass).toHaveBeenCalledWith(after);
    expect(google.updateGoogleObjects).toHaveBeenCalledWith(after);
  });

  it("still reaches the cards when the class update fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    google.updateGoogleClass.mockRejectedValueOnce(new Error("503"));
    await expect(notifyShopWallets(shop)).resolves.toBeUndefined();
    expect(google.updateGoogleObjects).toHaveBeenCalledOnce();
    expect(apns.pushToShopCards).toHaveBeenCalledWith("shop-1");
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});
