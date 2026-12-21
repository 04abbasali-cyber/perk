"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { backupCardEmail, cardStatus, confirmPhoneCode, demoReset, demoStamp, finishCardDetails, openCardHere, openWithCode, sendOpenCode, sendOpenLink, sendPhoneCode, type BackupState, type DemoState, type FinishState, type OpenLinkState, type PhoneState } from "../../actions";
import { Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Locked card page: email the owner a single-use link that opens the card on this phone. */
export function SendOpenLink({ slug, cardId, maskedEmail }: { slug: string; cardId: string; maskedEmail: string }) {
  const [state, action, pending] = useActionState<OpenLinkState, FormData>(() => sendOpenLink(slug, cardId), {});
  if (state.sentTo) return <p className="text-[15px] text-ok" role="status">Sent to {state.sentTo}. Open the email on this phone and tap the button.</p>;
  return (
    <form action={action} className="flex flex-col gap-2">
      <Button type="submit" loading={pending} className="w-full">Email a link to {maskedEmail}</Button>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

/** Six-digit code box: the phone offers the texted code above the keyboard (one-time-code). */
function CodeInput({ invalid }: { invalid?: boolean }) {
  return (
    <Input
      id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={7}
      placeholder="••••••" aria-label="6-digit code" invalid={invalid} required autoFocus
      className="text-center font-mono text-xl tracking-[0.4em]"
    />
  );
}

function TestModeNote() {
  return <p className="text-xs text-ink-muted">Test mode: no text is sent. The code is in the server log.</p>;
}

/**
 * Card page: confirm a mobile number with a texted code. The right code saves it and drops the free
 * stamps held for it on the card (the server redirects back with a notice).
 */
export function PhoneForm({ slug, cardId, cta }: { slug: string; cardId: string; cta: string }) {
  const [round, setRound] = useState(0);
  return <PhoneSteps key={round} slug={slug} cardId={cardId} cta={cta} restart={() => setRound((r) => r + 1)} />;
}

function PhoneSteps({ slug, cardId, cta, restart }: { slug: string; cardId: string; cta: string; restart: () => void }) {
  const [sent, send, sending] = useActionState<PhoneState, FormData>(sendPhoneCode.bind(null, slug, cardId), {});
  const [checked, check, checking] = useActionState<PhoneState, FormData>(confirmPhoneCode.bind(null, slug, cardId), {});
  if (sent.step !== "code" || !sent.phone) {
    return (
      <form action={send} className="flex flex-col gap-3" noValidate>
        <Field label="Mobile number" htmlFor="phone" hint="We'll text you a code. No marketing texts, ever." error={sent.error}>
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(613) 555-0142" invalid={!!sent.error} required />
        </Field>
        <Button type="submit" loading={sending} className="w-full">{cta}</Button>
      </form>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <form action={check} className="flex flex-col gap-3" noValidate>
        <p className="text-[15px] text-ink-soft" role="status">We texted a code to <span className="font-medium text-ink">{sent.display}</span>.</p>
        <input type="hidden" name="phone" value={sent.phone} />
        <CodeInput invalid={!!checked.error} />
        {checked.error && <p className="text-sm text-danger" role="alert">{checked.error}</p>}
        {sent.testMode && <TestModeNote />}
        <Button type="submit" loading={checking} className="w-full">Confirm</Button>
      </form>
      <div className="flex justify-between text-sm">
        <button type="button" onClick={restart} className="text-ink-soft underline underline-offset-2">Change number</button>
        <form action={send}>
          <input type="hidden" name="phone" value={sent.phone} />
          <button type="submit" disabled={sending} className="text-ink-soft underline underline-offset-2 disabled:opacity-50">{sending ? "Sending…" : "Send a new code"}</button>
        </form>
      </div>
    </div>
  );
}

/** Locked card page: text a code to the card's own number; the right code opens the card on this phone. */
export function OpenByText({ slug, cardId, maskedPhone }: { slug: string; cardId: string; maskedPhone: string }) {
  const [sent, send, sending] = useActionState<PhoneState, FormData>(() => sendOpenCode(slug, cardId), {});
  const [checked, check, checking] = useActionState<PhoneState, FormData>(openWithCode.bind(null, slug, cardId), {});
  if (sent.step !== "code") {
    return (
      <form action={send} className="flex flex-col gap-2">
        <Button type="submit" loading={sending} className="w-full">Text a code to {maskedPhone}</Button>
        {sent.error && <p className="text-sm text-danger" role="alert">{sent.error}</p>}
      </form>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <form action={check} className="flex flex-col gap-3" noValidate>
        <p className="text-[15px] text-ink-soft" role="status">We texted a code to <span className="font-medium text-ink">{sent.display}</span>.</p>
        <CodeInput invalid={!!checked.error} />
        {checked.error && <p className="text-sm text-danger" role="alert">{checked.error}</p>}
        {sent.testMode && <TestModeNote />}
        <Button type="submit" loading={checking} className="w-full">Open my card</Button>
      </form>
      <form action={send} className="text-sm">
        <button type="submit" disabled={sending} className="text-ink-soft underline underline-offset-2 disabled:opacity-50">{sending ? "Sending…" : "Send a new code"}</button>
      </form>
    </div>
  );
}

/** The emailed link lands here; the tap (not the page load) spends it, so mail scanners can't. */
export function OpenHereButton({ slug, cardId, token, label = "Open my card on this phone" }: { slug: string; cardId: string; token: string; label?: string }) {
  const [, action, pending] = useActionState<null, FormData>(async () => { await openCardHere(slug, cardId, token); return null; }, null);
  return (
    <form action={action}>
      <Button type="submit" loading={pending} className="w-full">{label}</Button>
    </form>
  );
}

/**
 * Opens the wallet pass once, right after sign-up (?add=apple|google). The URL is cleaned first so a
 * reload or the back button doesn't offer the pass again. When the Wallet sheet closes, the page checks
 * back a few times: if Wallet folded this card into one already on the phone, it moves to that card;
 * once the pass is in Wallet, it re-renders so the page says so.
 */
export function AutoAddToWallet({ href, slug, cardId }: { href: string; slug: string; cardId: string }) {
  const done = useRef(false);
  const router = useRouter();
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("add");
    window.history.replaceState(null, "", url.pathname + url.search);

    let checking = false;
    const check = async (left: number[]) => {
      const s = await cardStatus(slug, cardId).catch(() => null);
      if (s?.movedTo) return window.location.replace(s.movedTo);
      if (s?.inWallet) return router.refresh();
      const [next, ...rest] = left;
      if (next !== undefined) setTimeout(() => void check(rest), next);
    };
    const onReturn = () => {
      if (checking || document.visibilityState !== "visible") return;
      checking = true;
      // Wallet registers the pass (and we merge) a moment after Add; give it a few tries.
      setTimeout(() => void check([2500, 4000, 8000]), 1500);
    };
    window.addEventListener("focus", onReturn);
    // Google Wallet's save page navigates away; coming back may restore this page from the back cache.
    window.addEventListener("pageshow", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    // Not cleared on unmount: React's dev double-run would otherwise cancel it and the ref stops a retry.
    setTimeout(() => window.location.assign(href), 350);
  }, [href, slug, cardId, router]);
  return null;
}

export function BackupForm({ slug, cardId, defaultEmail }: { slug: string; cardId: string; defaultEmail: string }) {
  const [state, action, pending] = useActionState<BackupState, FormData>(backupCardEmail.bind(null, slug, cardId), {});
  if (state.ok) return <p className="text-sm text-ok">Sent! Check your inbox.</p>;
  return (
    <form action={action} className="flex gap-2">
      <Input name="email" type="email" placeholder="you@example.com" defaultValue={defaultEmail} required aria-label="Email" invalid={!!state.error} />
      <Button type="submit" variant="secondary" loading={pending} className="shrink-0">Email me</Button>
      {state.error && <p className="basis-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Details for a scan-to-Wallet card. Sends the link that confirms the email (and releases held stamps). */
export function FinishCardForm({ slug, cardId, marketingLabel, gift }: { slug: string; cardId: string; marketingLabel: string; gift: number }) {
  const [last, action, pending] = useActionState<FinishState, FormData>(finishCardDetails.bind(null, slug, cardId), {});
  const state: FinishState = pending ? {} : last;
  if (state.sentTo) {
    return (
      <p className="text-[15px] leading-[1.55] text-ink-soft" role="status">
        {state.existing
          ? `That email already has a card here, so we sent its link to ${state.sentTo}. Tap it on this phone to open that card.`
          : `Check ${state.sentTo} and tap the link on this phone${gift > 0 ? ` to collect your ${gift} free ${gift === 1 ? "stamp" : "stamps"}` : " to confirm your email"}.`}
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3.5" noValidate>
      <Field label="First name" htmlFor="firstName" error={state.errors?.firstName}>
        <Input id="firstName" name="firstName" autoComplete="given-name" autoCapitalize="words" maxLength={40} invalid={!!state.errors?.firstName} required />
      </Field>
      <Field label="Email" htmlFor="email" hint="We'll send a link to confirm it. It also gets your card back if you lose your phone." error={state.errors?.email}>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" invalid={!!state.errors?.email} required />
      </Field>
      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 block text-sm font-medium text-ink-soft">Birthday <span className="font-normal text-ink-muted">(optional, for a birthday treat)</span></legend>
        <div className="grid grid-cols-[1fr_6.5rem] gap-2.5">
          <Select name="birthMonth" aria-label="Birthday month" defaultValue="">
            <option value="">Month</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
          <Select name="birthDay" aria-label="Birthday day" defaultValue="">
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </Select>
        </div>
        {state.errors?.birthday && <p className="text-sm text-danger">{state.errors.birthday}</p>}
      </fieldset>
      <label className="flex items-start gap-3 text-[14px] leading-[1.45] text-ink-soft">
        <input type="checkbox" name="marketing" className="mt-0.5 h-5 w-5 flex-none accent-ink" />
        <span>{marketingLabel}</span>
      </label>
      {state.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
      <Button type="submit" loading={pending} className="w-full">{gift === 1 ? "Get my free stamp" : gift > 0 ? `Get my ${gift} free stamps` : "Save my details"}</Button>
    </form>
  );
}

/**
 * Landing-page demo café only: the visitor stamps their own card and watches it land in Wallet.
 * Once the last stamp banks the reward, they can start over.
 */
export function DemoStamper({ slug, cardId, stamps, total, reward, inWallet }: { slug: string; cardId: string; stamps: number; total: number; reward: string | null; inWallet: boolean }) {
  const router = useRouter();
  const [state, stamp, stamping] = useActionState<DemoState, FormData>(async () => {
    const r = await demoStamp(slug, cardId);
    if (!r.error) router.refresh();
    return r;
  }, {});
  const [, reset, resetting] = useActionState<DemoState, FormData>(async () => {
    const r = await demoReset(slug, cardId);
    if (!r.error) router.refresh();
    return r;
  }, {});
  const done = !!reward;
  const left = total - stamps;
  return (
    <section className="mt-6 rounded-3xl border-2 border-dashed border-line bg-paper p-5" data-testid="demo-stamper">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted">Demo café</p>
      {done ? (
        <>
          <h2 className="mt-1 text-[20px] font-semibold tracking-[-0.01em]">That&rsquo;s the punchline</h2>
          <p className="mt-1 text-[15px] leading-[1.55] text-ink-soft">{inWallet ? "Your phone just told you the free drink is ready. " : ""}That&rsquo;s the moment that brings a regular back to the counter.</p>
          <div className="mt-4 flex flex-col gap-2.5">
            <Link href="/start" className={buttonClass("primary", "md", "w-full")}>Design your caf&eacute;&rsquo;s card</Link>
            <form action={reset}><Button type="submit" variant="secondary" loading={resetting} className="w-full">Start again</Button></form>
          </div>
        </>
      ) : (
        <>
          <h2 className="mt-1 text-[20px] font-semibold tracking-[-0.01em]">You&rsquo;re the barista now</h2>
          <p className="mt-1 text-[15px] leading-[1.55] text-ink-soft">
            {inWallet
              ? "Tap to stamp your own card, then lock your phone. The stamp lands on your Wallet card in a few seconds."
              : "Add the card to your Wallet below, then come back here and stamp it. The stamp lands on your phone in a few seconds."}
          </p>
          <form action={stamp} className="mt-4">
            <Button type="submit" loading={stamping} className="w-full">Give me a stamp</Button>
          </form>
          <p className="mt-2.5 text-center text-[13px] text-ink-muted" role="status">
            {state.error ?? (state.stamps !== undefined ? `Stamped. ${left} to go.` : `${left} more for the free drink.`)}
          </p>
        </>
      )}
    </section>
  );
}
