import { requireShop } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { publicShop } from "@/lib/db/queries/shops";
import type { OfferKind } from "@/lib/db/schema";
import { listOffers, offerAudience, offerQuota, runningOffer } from "@/lib/domain/offers";
import { OFFERS_PER_WINDOW, OFFER_WINDOW_DAYS, offerDay } from "@/lib/domain/offer-text";
import { Badge } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { EndOfferButton, OfferForm } from "./form";

export const metadata = { title: "Offers" };

const people = (n: number) => `${n.toLocaleString("en-CA")} ${n === 1 ? "customer" : "customers"}`;
const day = (d: Date) => offerDay(d.toISOString().slice(0, 10));
/** Nothing to hand over or count for a message. */
const used = (o: { kind: OfferKind; used: number }) => (o.kind === "message" ? null : `used by ${people(o.used)}`);

export default async function OffersPage() {
  const { shop } = await requireShop();
  const [audience, quota, running, sent] = await Promise.all([offerAudience(db, shop.id), offerQuota(db, shop.id), runningOffer(db, shop.id), listOffers(db, shop.id)]);
  const live = running && sent.find((o) => o.id === running.id);
  const past = sent.filter((o) => o.id !== live?.id);
  const blocked = quota.left === 0
    ? `You've sent ${OFFERS_PER_WINDOW} in the last ${OFFER_WINDOW_DAYS} days. You can send the next one on ${day(quota.nextAt!)}.`
    : audience === 0 ? "No one has turned on offers yet. Customers switch them on at the bottom of their card." : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Offers</h1>
          <p className="max-w-xl text-ink-soft">Put an offer on your customers&rsquo; cards and let their phones know. Only people who turned offers on get them.</p>
        </div>
        <p className="text-sm text-ink-muted"><strong className="font-semibold text-ink">{people(audience)}</strong> with offers on · <strong className="font-semibold text-ink">{quota.left} of {OFFERS_PER_WINDOW}</strong> left this month</p>
      </div>

      {live ? (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge tone="ok">Running</Badge>
            <p className="mt-2 font-heading text-2xl text-ink">{live.text}</p>
            <p className="mt-1 text-sm text-ink-soft">Until {offerDay(live.endsOn)} · sent to {people(live.recipients)}{used(live) && ` · ${used(live)}`}</p>
          </div>
          <EndOfferButton offerId={live.id} />
        </Card>
      ) : (
        <OfferForm shop={publicShop(shop)} audience={audience} blocked={blocked} />
      )}

      {past.length > 0 && (
        <Card>
          <CardTitle>Sent before</CardTitle>
          <ul className="-mb-3.5 mt-3 divide-y divide-line border-t border-line">
            {past.map((o) => (
              <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5">
                <span className="font-medium text-ink">{o.text}</span>
                <span className="text-sm text-ink-muted">{day(o.createdAt)} · {people(o.recipients)}{used(o) && ` · ${used(o)}`}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
