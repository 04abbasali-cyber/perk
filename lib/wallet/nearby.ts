import type { Card, Shop } from "@/lib/db/schema";

type NearbyShop = Pick<Shop, "name" | "nearbyAlerts" | "latitude" | "longitude" | "nearbyText" | "stampsRequired">;

/** The shop's location for wallet passes, or null while nearby reminders are off or unset. */
export function nearbyLocation(shop: NearbyShop): { latitude: number; longitude: number } | null {
  if (!shop.nearbyAlerts || shop.latitude == null || shop.longitude == null) return null;
  if (Math.abs(shop.latitude) > 90 || Math.abs(shop.longitude) > 180) return null;
  return { latitude: shop.latitude, longitude: shop.longitude };
}

/** Apple's lock-screen line near the shop: the owner's text, or a nudge built from the card. */
export function nearbyText(shop: NearbyShop, card: Pick<Card, "stamps" | "pendingRewards">): string {
  const custom = shop.nearbyText?.trim();
  if (custom) return custom;
  if (card.pendingRewards.length > 0) return `Your free drink is waiting at ${shop.name}.`;
  const left = shop.stampsRequired - card.stamps;
  return left === 1 ? `${shop.name} is close. One stamp to your free drink.` : `${shop.name} is close. ${left} stamps to your free drink.`;
}

/** "43.6532, -79.3832" (as copied from Google Maps) → numbers; null when it doesn't parse. */
export function parseCoordinates(raw: string): { latitude: number; longitude: number } | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(raw);
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}
