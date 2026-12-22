import type { Offer } from "@/lib/db/schema";

/** Limits and wording for offers, with nothing from the database, so the browser can use them too. */
export const OFFERS_PER_WINDOW = 2;
export const OFFER_WINDOW_DAYS = 30;
export const OFFER_MAX_DAYS = 31;
export const OFFER_TEXT_MAX = 80;
export const DOUBLE_TEXT = "Double stamps";

type LineOffer = Pick<Offer, "text" | "endsOn">;

/** "Sat 26 Dec" from "2026-12-26". */
export function offerDay(endsOn: string): string {
  const d = new Date(`${endsOn}T00:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-CA", { ...o, timeZone: "UTC" }).replace(".", "");
  return `${part({ weekday: "short" })} ${d.getUTCDate()} ${part({ month: "short" })}`;
}

/** The one line the customer gets: "Double stamps until Sat 26 Dec." / "Free cookie with any latte. Until Sat 26 Dec." */
export function offerLine(o: LineOffer): string {
  if (o.text === DOUBLE_TEXT) return `${DOUBLE_TEXT} until ${offerDay(o.endsOn)}.`;
  return `${/[.!?]$/.test(o.text) ? o.text : `${o.text}.`} Until ${offerDay(o.endsOn)}.`;
}
