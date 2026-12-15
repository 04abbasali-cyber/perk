import Link from "next/link";
import { requireShop } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { recentEvents } from "@/lib/db/queries/events";
import { AWAY_AFTER_DAYS, INSIGHT_WINDOW_DAYS, UNUSUAL_STAMPS_PER_DAY, getInsights, getPulse, notSeenLately, oneCoffeeAway, unusualStamping, type DayPoint, type PersonRow } from "@/lib/db/queries/insights";
import { STAFF_PIN_SHOP_LIMIT, isRateLimited, staffPinFailKey } from "@/lib/security/rate-limit";
import { getEnv } from "@/lib/env";
import { CopyButton } from "@/components/copy-button";
import { Card } from "@/components/ui/card";
import { EventBadge, SOURCE_LABELS, fmtTime } from "@/components/event-badge";

export const metadata = { title: "Overview" };

const fmt = (n: number) => n.toLocaleString("en-CA");

export default async function OverviewPage({ searchParams }: PageProps<"/dashboard">) {
  const { shop } = await requireShop();
  const sp = await searchParams;
  const [stats, pulse, close, away, recent, flags, pinLocked] = await Promise.all([
    getInsights(db, shop.id),
    getPulse(db, shop.id),
    oneCoffeeAway(db, shop.id, 5),
    notSeenLately(db, shop.id, new Date(), 5),
    recentEvents(db, shop.id, 6),
    unusualStamping(db, shop.id),
    isRateLimited(db, staffPinFailKey(shop.id), STAFF_PIN_SHOP_LIMIT.limit, STAFF_PIN_SHOP_LIMIT.windowMs),
  ]);
  const url = `${getEnv().NEXT_PUBLIC_APP_URL}/${shop.slug}`;
  const displayUrl = url.replace(/^https?:\/\//, "");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-muted">{shop.name}</p>
          <h1 className="text-3xl font-medium tracking-tight text-ink">Overview</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-10 min-w-0 items-center gap-2 rounded-full border border-line bg-paper pl-4 pr-1">
            <span aria-hidden className="h-2 w-2 flex-none rounded-full bg-ok" />
            <a href={url} target="_blank" rel="noreferrer" className="max-w-[16rem] truncate font-mono text-xs text-ink-soft hover:text-ink" title="Your customer link">
              {displayUrl}
            </a>
            <CopyButton text={url} />
          </div>
          <Link href="/dashboard/print" className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-medium text-cream hover:bg-accent">
            Print poster
          </Link>
        </div>
      </header>

      {sp.welcome === "1" && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-accent/20 bg-accent-soft px-5 py-4">
          <div>
            <p className="font-heading text-lg text-accent">Your card is live 🎉</p>
            <p className="text-sm text-ink-soft">Next: print the counter poster so customers can grab their card, and share the staff link with your team.</p>
          </div>
          <Link href="/dashboard/print" className="inline-flex h-9 items-center rounded-full bg-accent px-4 text-sm font-medium text-cream">Go to Print</Link>
        </div>
      )}

      {pinLocked && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-brick/30 bg-brick/5 px-5 py-4" role="alert">
          <div>
            <p className="font-medium text-brick">Staff mode is locked</p>
            <p className="text-sm text-ink-soft">Someone entered a wrong staff PIN {STAFF_PIN_SHOP_LIMIT.limit} times this hour. If it wasn&rsquo;t your team, make a new PIN.</p>
          </div>
          <Link href="/dashboard/settings" className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-sm font-medium text-cream">New PIN in Settings</Link>
        </div>
      )}

      {flags.length > 0 && (
        <div className="rounded-card border border-honey/50 bg-honey/10 px-5 py-4">
          <p className="font-medium text-ink">Worth a look</p>
          <p className="text-sm text-ink-soft">These cards got {UNUSUAL_STAMPS_PER_DAY} or more stamps in one day. Fine for a group order; worth asking about otherwise.</p>
          <ul className="mt-3 divide-y divide-line/70 text-sm">
            {flags.map((f) => (
              <li key={f.cardId + f.day} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/dashboard/customers?q=${f.shortCode}`} className="min-w-0 truncate hover:underline">
                  <span className="font-medium">{f.firstName ?? "Guest"}</span> <span className="font-mono text-xs text-ink-muted">{f.shortCode}</span>
                </Link>
                <span className="flex-none tabular-nums text-ink-soft">{f.stamps} stamps on {new Date(f.day + "T12:00:00Z").toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* KPIs */}
      <section aria-label={`Last ${INSIGHT_WINDOW_DAYS} days`} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="relative col-span-2 overflow-hidden rounded-card bg-accent p-5 text-cream sm:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wide text-cream/65">Visits stamped</p>
          <div className="mt-2 flex items-end justify-between gap-3">
            <div>
              <p className="font-heading text-4xl font-medium leading-none tabular-nums">{fmt(stats.visits30d)}</p>
              <p className="mt-2 text-xs text-cream/70"><Trend now={stats.visits30d} prev={pulse.visitsPrev} onDark /> {stats.visitsToday} today</p>
            </div>
            <MiniBars values={pulse.days.slice(-10).map((d) => d.visits)} />
          </div>
        </div>
        <Kpi label="Members" value={fmt(stats.members)} foot={<><Trend now={stats.newMembers30d} prev={pulse.joinedPrev} /> {stats.newMembers30d ? `+${stats.newMembers30d} new` : "no new yet"}</>} />
        <Kpi label="Came back" value={stats.cameBack === null ? "–" : `${Math.round(stats.cameBack * 100)}%`} foot="Stamped again after joining" />
        <Kpi className="col-span-2 sm:col-span-1" label="Free drinks" value={fmt(stats.freeDrinks30d)} foot={<><Trend now={stats.freeDrinks30d} prev={pulse.redeemedPrev} /> handed over</>} />
      </section>

      {/* Chart + card progress */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-ink">Visits per day</h2>
              <p className="text-sm text-ink-muted">Last {INSIGHT_WINDOW_DAYS} days</p>
            </div>
            <Legend />
          </div>
          <VisitsChart days={pulse.days} />
        </Card>

        <Card className="flex flex-col bg-accent-soft/60">
          <h2 className="text-lg font-medium text-ink">Where cards are</h2>
          <p className="text-sm text-ink-muted">Members by stamps on their card</p>
          <Progress progress={pulse.progress} />
          <div className="mt-auto flex items-center gap-3 rounded-xl bg-paper px-4 py-3">
            <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-honey/15 text-honey">
              <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8h13v3.5h-13zM4.5 11.5V17h11v-5.5M10 8v9M10 8c-1-2.6-4.5-3.6-4.5-1.3C5.5 8 10 8 10 8zm0 0c1-2.6 4.5-3.6 4.5-1.3C14.5 8 10 8 10 8z" /></svg>
            </span>
            <p className="text-sm text-ink-soft">
              <span className="font-heading text-xl font-medium text-ink tabular-nums">{fmt(pulse.rewardsWaiting)}</span>{" "}
              reward{pulse.rewardsWaiting === 1 ? "" : "s"} waiting to be claimed
            </p>
          </div>
        </Card>
      </div>

      {/* People */}
      <div className="grid gap-4 lg:grid-cols-2">
        <PeopleCard
          title="One coffee away"
          blurb="Their next stamp earns the reward. A nice one to mention at the till."
          empty="Nobody is one stamp away right now."
          people={close}
          meta={(p) => `Seen ${ago(p.lastSeen)}`}
          tone="accent"
        />
        <PeopleCard
          title="Haven't seen in a while"
          blurb={`No stamp in ${AWAY_AFTER_DAYS}+ days, closest to a reward first.`}
          empty="Everyone's been in recently."
          people={away}
          meta={(p) => `${p.stamps} stamp${p.stamps === 1 ? "" : "s"} · ${ago(p.lastSeen)}`}
          tone="brick"
        />
      </div>

      {/* Activity */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-ink">Recent activity</h2>
          <Link href="/dashboard/activity" className="rounded-full border border-line px-3 py-1 text-xs font-medium text-ink-soft hover:bg-cream">See all</Link>
        </div>
        {recent.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">Nothing yet. Once customers add cards and get stamped, it shows up here.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-muted">
                  <th className="pb-2 font-normal">Event</th>
                  <th className="pb-2 font-normal">Card</th>
                  <th className="hidden pb-2 font-normal sm:table-cell">By</th>
                  <th className="pb-2 text-right font-normal">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line">
                {recent.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-3"><EventBadge type={e.type} /></td>
                    <td className="py-2.5 pr-3 font-mono text-ink-soft">{e.cardShortCode}</td>
                    <td className="hidden py-2.5 pr-3 text-ink-soft sm:table-cell">{SOURCE_LABELS[e.source] ?? e.source}</td>
                    <td className="whitespace-nowrap py-2.5 text-right text-ink-muted"><time>{fmtTime(e.createdAt)}</time></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Kpi({ label, value, foot, className = "" }: { label: string; value: string; foot: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-card border border-line bg-paper p-5 ${className}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className="mt-2 font-heading text-4xl font-medium leading-none tabular-nums text-ink">{value}</p>
      <p className="mt-2 text-xs text-ink-muted">{foot}</p>
    </div>
  );
}

/** Change against the previous window. Hidden when there's nothing to compare to. */
function Trend({ now, prev, onDark = false }: { now: number; prev: number; onDark?: boolean }) {
  if (!prev) return null;
  const pct = Math.round(((now - prev) / prev) * 100);
  const up = pct >= 0;
  const color = onDark ? (up ? "text-cream" : "text-[#f2b8a8]") : up ? "text-ok" : "text-brick";
  return (
    <span className={`mr-1 inline-flex items-center gap-0.5 font-medium ${color}`} title="Compared with the 30 days before">
      <span aria-hidden>{up ? "↗" : "↘"}</span>
      {Math.abs(pct)}%
    </span>
  );
}

function MiniBars({ values }: { values: number[] }) {
  if (values.every((v) => v === 0)) return null;
  const max = Math.max(1, ...values);
  return (
    <div aria-hidden className="flex h-12 items-end gap-1">
      {values.map((v, i) => (
        <span key={i} className={`w-1.5 rounded-full ${i === values.length - 1 ? "bg-honey" : "bg-cream/35"}`} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex items-center gap-3 text-xs text-ink-muted">
      <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-accent" />Visits</span>
      <span className="inline-flex items-center gap-1.5"><span className="h-0 w-3 border-t border-dashed border-ink-muted" />Average</span>
    </div>
  );
}

function VisitsChart({ days }: { days: DayPoint[] }) {
  const max = Math.max(...days.map((d) => d.visits));
  const total = days.reduce((s, d) => s + d.visits, 0);
  if (total === 0) {
    return (
      <div className="mt-6 grid h-52 place-items-center rounded-xl border border-dashed border-line text-sm text-ink-muted">
        No stamps yet. The first visits will show up here.
      </div>
    );
  }
  const top = niceMax(max);
  const avg = total / days.length;
  const label = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="mt-5 flex gap-3" role="img" aria-label={`Visits per day over the last ${days.length} days, ${total} in total, peak ${max} in a day.`}>
      <div aria-hidden className="flex h-52 flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-ink-muted">
        <span>{top}</span>
        <span>{Math.round(top / 2)}</span>
        <span>0</span>
      </div>
      <div className="relative flex-1">
        <div aria-hidden className="absolute inset-x-0 top-0 h-46 border-t border-line" />
        <div aria-hidden className="absolute inset-x-0 top-23 border-t border-line/70" />
        <div className="relative flex h-46 items-end gap-[3px] border-b border-line sm:gap-1.5">
          {days.map((d, i) => {
            const isToday = i === days.length - 1;
            return (
              <div key={d.day} className="group relative flex h-full flex-1 items-end">
                <div
                  className={`w-full rounded-t-[4px] transition-colors ${isToday ? "bg-ink" : d.visits >= avg ? "bg-accent" : "bg-accent/35"} group-hover:bg-honey`}
                  style={{ height: d.visits ? `${(d.visits / top) * 100}%` : "2px" }}
                />
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] text-cream opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
                  {label(d.day)} · <b className="font-semibold">{d.visits}</b> visit{d.visits === 1 ? "" : "s"}
                  {d.joined ? ` · ${d.joined} joined` : ""}
                </div>
              </div>
            );
          })}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-ink/55" style={{ top: `${(1 - avg / top) * 11.5}rem` }} />
        <div aria-hidden className="mt-1.5 flex justify-between text-[11px] text-ink-muted">
          <span>{label(days[0].day)}</span>
          <span>{label(days[Math.floor(days.length / 2)].day)}</span>
          <span>Today</span>
        </div>
      </div>
    </div>
  );
}

function niceMax(n: number): number {
  if (n <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(n)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= n) return m * step;
  return 10 * step;
}

function Progress({ progress }: { progress: number[] }) {
  const total = progress.reduce((s, n) => s + n, 0);
  if (total === 0) return <p className="my-6 text-sm text-ink-muted">No members yet.</p>;
  // Group into four bands so a 10- or 12-stamp card still reads at a glance.
  const req = progress.length;
  const a = Math.floor(req / 3), b = Math.floor((2 * req) / 3);
  const bands = [
    { label: "Just started", from: 0, to: Math.min(a, req - 2) },
    { label: "Getting there", from: a + 1, to: Math.min(b, req - 2) },
    { label: "Nearly there", from: b + 1, to: req - 2 },
    { label: "One away", from: req - 1, to: req - 1 },
  ].filter((b) => b.from <= b.to);
  return (
    <ul className="my-5 space-y-3">
      {bands.map((b, i) => {
        const n = progress.slice(b.from, b.to + 1).reduce((s, x) => s + x, 0);
        const pct = Math.round((n / total) * 100);
        const last = i === bands.length - 1;
        return (
          <li key={b.label}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-ink">{b.label} <span className="text-xs text-ink-muted">{b.from === b.to ? `${b.from}` : `${b.from}–${b.to}`} stamps</span></span>
              <span className="tabular-nums text-ink-soft">{fmt(n)}</span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper">
              <div className={`h-full rounded-full ${last ? "bg-honey" : "bg-accent"}`} style={{ width: `${Math.max(n ? 3 : 0, pct)}%`, opacity: last ? 1 : 0.45 + i * 0.25 }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PeopleCard({ title, blurb, empty, people, meta, tone }: { title: string; blurb: string; empty: string; people: PersonRow[]; meta: (p: PersonRow) => string; tone: "accent" | "brick" }) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-ink">{title}</h2>
          <p className="text-sm text-ink-muted">{blurb}</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${tone === "accent" ? "bg-accent-soft text-accent" : "bg-brick/10 text-brick"}`}>{people.length}</span>
      </div>
      {people.length === 0 ? (
        <p className="mt-4 rounded-xl bg-cream/70 px-4 py-6 text-center text-sm text-ink-muted">{empty}</p>
      ) : (
        <ul className="mt-3 space-y-1">
          {people.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/customers?q=${encodeURIComponent(p.shortCode)}`} className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-2 text-sm hover:bg-cream">
                <span className="flex min-w-0 items-center gap-3">
                  <span aria-hidden className={`grid h-9 w-9 flex-none place-items-center rounded-full font-heading text-sm ${tone === "accent" ? "bg-accent-soft text-accent" : "bg-brick/10 text-brick"}`}>
                    {(p.firstName ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{p.firstName ?? "No name"}</span>
                    <span className="block font-mono text-xs text-ink-muted">{p.shortCode}</span>
                  </span>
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
