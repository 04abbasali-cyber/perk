import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { walletRegistrations, type Shop } from "@/lib/db/schema";
import { authenticatePassRequest } from "@/lib/wallet/apple-auth";
import { markWelcomeNudge, mergeDeviceCards } from "@/lib/domain/cards";
import { scheduleWalletUpdate } from "@/lib/wallet";

type Ctx = RouteContext<"/api/wallet/apple/v1/devices/[deviceId]/registrations/[passTypeId]/[serial]">;

/** Register a device to receive push notifications for a pass. */
export async function POST(req: Request, ctx: Ctx) {
  const { deviceId, serial } = await ctx.params;
  const found = await authenticatePassRequest(req, serial);
  if (!found) return new Response(null, { status: 401 });
  let pushToken: string | undefined;
  try {
    pushToken = (await req.json())?.pushToken;
  } catch {
    /* fallthrough */
  }
  if (!pushToken) return new Response(null, { status: 400 });
  const existing = await db.select().from(walletRegistrations).where(and(eq(walletRegistrations.deviceLibraryId, deviceId), eq(walletRegistrations.cardId, serial)));
  if (existing.length) {
    await db.update(walletRegistrations).set({ pushToken }).where(and(eq(walletRegistrations.deviceLibraryId, deviceId), eq(walletRegistrations.cardId, serial)));
    return new Response(null, { status: 200 });
  }
  await db.insert(walletRegistrations).values({ deviceLibraryId: deviceId, cardId: serial, pushToken });
  await mergeDuplicates(deviceId);
  await sendWelcomeNudge(found.shop, serial);
  return new Response(null, { status: 201 });
}

/** Unregister a device. */
export async function DELETE(req: Request, ctx: Ctx) {
  const { deviceId, serial } = await ctx.params;
  const found = await authenticatePassRequest(req, serial);
  if (!found) return new Response(null, { status: 401 });
  await db.delete(walletRegistrations).where(and(eq(walletRegistrations.deviceLibraryId, deviceId), eq(walletRegistrations.cardId, serial)));
  return new Response(null, { status: 200 });
}

/** First time this pass lands in Wallet: push the one-time "free stamps waiting" line to the lock screen. */
async function sendWelcomeNudge(shop: Shop, cardId: string): Promise<void> {
  try {
    const card = await markWelcomeNudge(db, cardId);
    if (card) scheduleWalletUpdate(shop, card);
  } catch (e) {
    console.error("[wallet] welcome nudge failed", e);
  }
}

/** A second card for the same shop on this phone: fold it into the first and refresh both passes. */
async function mergeDuplicates(deviceId: string): Promise<void> {
  try {
    for (const m of await mergeDeviceCards(db, deviceId)) {
      scheduleWalletUpdate(m.shop, m.keeper);
      for (const c of m.merged) scheduleWalletUpdate(m.shop, c);
    }
  } catch (e) {
    console.error("[wallet] merging duplicate cards failed", e);
  }
}
