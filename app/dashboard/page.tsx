import Link from "next/link";
import { requireShop } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { recentEvents } from "@/lib/db/queries/events";
import { AWAY_AFTER_DAYS, INSIGHT_WINDOW_DAYS, getInsights, notSeenLately, oneCoffeeAway, type PersonRow } from "@/lib/db/queries/insights";
import { getEnv } from "@/lib/env";
import { Stat } from "@/components/stat";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/copy-button";
import { Card, CardTitle } from "@/components/ui/card";
import { EventBadge, SOURCE_LABELS, fmtTime } from "@/components/event-badge";

export const metadata = { title: "Overview" };

export default async function OverviewPage({ searchParams }: PageProps<"/dashboard">) {
  const { shop } = await requireShop();
  const sp = await searchParams;
  const [stats, close, away, recent] = await Promise.all([
    getInsights(db, shop.id),
    oneCoffeeAway(db, shop.id),
    notSeenLately(db, shop.id),
    recentEvents(db, shop.id, 8),
  ]);
  const url = `${getEnv().NEXT_PUBLIC_APP_URL}/${shop.slug}`;
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-ink-soft">{shop.name}</p>
        </div>
        <Badge tone="accent">{shop.stampMode === "barista" ? "Staff scan customers" : "Customers scan QR"}</Badge>
      </div>

      {sp.welcome === "1" && (
        <Card className="border-accent/40 bg-accent-soft/40">
          <CardTitle>Your card is live 🎉</CardTitle>
          <p className="mt-1 text-sm text-ink-soft">Next: print the counter poster so customers can grab their card, and share the staff link with your team.</p>
          <Link href="/dashboard/print" className="mt-3 inline-flex h-9 items-center rounded-full bg-ink px-4 text-sm font-medium text-cream">Go to Print</Link>
        </Card>
      )}

      <Card>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Your customer URL</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <a href={url} target="_blank" rel="noreferrer" className="break-all font-mono text-base text-ink underline decoration-line underline-offset-4 sm:text-lg">{url}</a>
          <CopyButton text={url} />
        </div>
      </Card>

      <section aria-labelledby="numbers">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="numbers" className="text-lg">How it&rsquo;s going</h2>
          <p className="text-xs text-ink-muted">Last {INSIGHT_WINDOW_DAYS} days</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat label="Members" value={stats.members.toLocaleString("en-CA")} hint={stats.newMembers30d ? `+${stats.newMembers30d} new` : "All time"} />
          <Stat label="Came back" value={stats.cameBack === null ? "–" : `${Math.round(stats.cameBack * 100)}%`} hint="Stamped again after joining" />
          <Stat label="Visits stamped" value={stats.visits30d.toLocaleString("en-CA")} hint={`${stats.visitsToday} today`} />
          <Stat label="Free drinks" value={stats.freeDrinks30d.toLocaleString("en-CA")} hint="Handed over" />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <PeopleCard
          title="One coffee away"
          blurb="Their next stamp earns the free drink. A nice one to mention at the till."
          empty="Nobody is one stamp away right now."
          people={close}
          meta={(p) => `Seen ${ago(p.lastSeen)}`}
        />
        <PeopleCard
          title="Haven't seen in a while"
          blurb={`Regulars with no stamp in ${AWAY_AFTER_DAYS}+ days, closest to a reward first.`}
          empty="Everyone's been in recently."
          people={away}
          meta={(p) => `${p.stamps} stamp${p.stamps === 1 ? "" : "s"} · last ${ago(p.lastSeen)}`}
        />
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <CardTitle>Recent activity</CardTitle>
          <Link href="/dashboard/activity" className="text-sm text-accent-strong underline">See all</Link>
        </div>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Nothing yet. Once customers add cards and get stamped, it shows up here.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {recent.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="flex min-w-0 items-center gap-3"><EventBadge type={e.type} /><span className="truncate font-mono text-ink-soft">{e.cardShortCode}</span></div>
                <div className="flex shrink-0 flex-col items-end text-right text-xs text-ink-muted sm:flex-row sm:gap-1 sm:text-sm">
                  <span>{SOURCE_LABELS[e.source] ?? e.source}</span>
                  <span aria-hidden className="hidden sm:inline">·</span>
                  <time className="whitespace-nowrap">{fmtTime(e.createdAt)}</time>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function PeopleCard({ title, blurb, empty, people, meta }: { title: string; blurb: string; empty: string; people: PersonRow[]; meta: (p: PersonRow) => string }) {
  return (
    <Card>
      <CardTitle className="font-heading text-lg font-medium">{title}</CardTitle>
      <p className="mt-0.5 text-sm text-ink-soft">{blurb}</p>
      {people.length === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/customers?q=${encodeURIComponent(p.shortCode)}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-cream/60">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden className="grid h-8 w-8 flex-none place-items-center rounded-full bg-accent-soft font-heading text-sm text-accent">{(p.firstName ?? "?").slice(0, 1).toUpperCase()}</span>
                  <span className="truncate font-medium text-ink">{p.firstName ?? "No name"}</span>
                  <span className="font-mono text-xs text-ink-muted">{p.shortCode}</span>
                </span>
                <span className="shrink-0 text-xs text-ink-muted">{meta(p)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ago(d: Date): string {
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}
