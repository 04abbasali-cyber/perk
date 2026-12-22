"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { OfferKind } from "@/lib/db/schema";
import { DOUBLE_TEXT, OFFER_TEXT_MAX, offerLine } from "@/lib/domain/offer-text";
import type { CardFace } from "@/components/stamp-card";
import { LockScreenView } from "@/components/stamp-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { endShopOffer, sendShopOffer, type OfferState } from "./actions";

const KINDS: { id: OfferKind; title: string; hint: string }[] = [
  { id: "double", title: "Double stamps", hint: "Every stamp counts twice. The scanner does it for you." },
  { id: "extra", title: "A free extra", hint: "Once per customer. Staff tap a button when they hand it over." },
  { id: "message", title: "Just a message", hint: "News from your café, like a new drink or holiday hours." },
];

const QUICK = [{ label: "Today", days: 0 }, { label: "3 days", days: 2 }, { label: "1 week", days: 6 }, { label: "2 weeks", days: 13 }];

const customers = (n: number) => `${n.toLocaleString("en-CA")} ${n === 1 ? "customer" : "customers"}`;

/** YYYY-MM-DD on the owner's own calendar, `days` from today. */
function localDay(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function OfferForm({ shop, audience, blocked }: { shop: CardFace; audience: number; /** Why nothing can be sent right now. */ blocked: string | null }) {
  const [state, action, pending] = useActionState<OfferState, FormData>(sendShopOffer, {});
  const [kind, setKind] = useState<OfferKind>("double");
  const [text, setText] = useState("");
  const [day, setDay] = useState("");
  const [checking, setChecking] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const words = kind === "double" ? DOUBLE_TEXT : text.trim() || (kind === "extra" ? "Free cookie with any latte" : "Our autumn menu is here");
  const line = day ? offerLine({ text: words, endsOn: day }) : `${words}…`;

  const send = () => {
    const fd = new FormData(form.current!);
    // The end of the last day by the owner's clock, not the server's.
    fd.set("endsAt", new Date(`${day}T23:59:59`).toISOString());
    setChecking(false);
    startTransition(() => action(fd));
  };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <form ref={form} className="space-y-6" onSubmit={(e) => { e.preventDefault(); setChecking(true); }} onChange={() => setChecking(false)}>
          <fieldset>
            <legend className="text-sm font-medium text-ink-soft">What are you offering?</legend>
            <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
              {KINDS.map((k) => (
                <label key={k.id} className="flex cursor-pointer flex-col rounded-xl border border-line p-4 has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/50">
                  <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} className="sr-only" />
                  <span className="text-[15px] font-semibold text-ink">{k.title}</span>
                  <span className="mt-1 text-sm text-ink-soft">{k.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {kind !== "double" && (
            <Field label={kind === "extra" ? "What do they get?" : "Your message"} htmlFor="text" error={state.errors?.text} hint={`${text.length}/${OFFER_TEXT_MAX}. Keep it about your café.`}>
              <Input id="text" name="text" value={text} onChange={(e) => setText(e.target.value)} minLength={3} maxLength={OFFER_TEXT_MAX} required placeholder={kind === "extra" ? "Free cookie with any latte" : "Our autumn menu is here"} invalid={!!state.errors?.text} />
            </Field>
          )}

          <Field label="Last day" htmlFor="endsOn" error={state.errors?.ends} hint="It comes off everyone's card after that.">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-44"><Input id="endsOn" name="endsOn" type="date" value={day} onChange={(e) => setDay(e.target.value)} required invalid={!!state.errors?.ends} /></div>
              {QUICK.map((q) => (
                <button key={q.label} type="button" onClick={() => { setDay(localDay(q.days)); setChecking(false); }} className="h-9 rounded-full border border-line px-3.5 text-sm text-ink-soft hover:bg-accent-soft/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50">{q.label}</button>
              ))}
            </div>
          </Field>

          {state.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
          {checking ? (
            <div className="rounded-xl border border-honey/50 bg-honey/10 p-4" role="alert">
              <p className="font-medium text-ink">Send &ldquo;{line}&rdquo; to {customers(audience)}?</p>
              <p className="mt-0.5 text-sm text-ink-soft">It goes out straight away and can&rsquo;t be unsent. It uses one of your two offers for the month.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" loading={pending} onClick={send}>Send now</Button>
                <Button type="button" variant="ghost" onClick={() => setChecking(false)}>Keep editing</Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" size="lg" loading={pending} disabled={!!blocked}>{audience > 0 ? `Send to ${customers(audience)}` : "Send offer"}</Button>
              {blocked && <p className="max-w-md text-sm text-ink-muted">{blocked}</p>}
            </div>
          )}
        </form>
      </Card>

      <div>
        <LockScreenView shop={shop} stamps={0} message={line} />
        <p className="mt-3 text-sm text-ink-muted">How it looks on an iPhone. On Android, Google writes the lock-screen line itself and shows your offer when they tap it.</p>
      </div>
    </div>
  );
}

export function EndOfferButton({ offerId }: { offerId: string }) {
  const [, action, pending] = useActionState(async () => endShopOffer(offerId), undefined);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm("End this offer now? It comes off everyone's card. It still counts as one of your two.")) e.preventDefault(); }}>
      <Button type="submit" variant="secondary" loading={pending}>End offer</Button>
    </form>
  );
}
