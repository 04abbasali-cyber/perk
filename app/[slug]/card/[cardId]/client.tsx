"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { backupCardEmail, cardStatus, confirmPhoneCode, demoReset, demoStamp, finishCardDetails, openCardHere, openWithCode, sendOpenCode, sendOpenLink, sendPhoneCode, setCardOffers, type BackupState, type DemoState, type FinishState, type OffersState, type OpenLinkState, type PhoneState } from "../../actions";
import { BirthdayFields } from "@/components/birthday-fields";
import { Field } from "@/components/ui/label";
import { Button, buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CodeInput, PhoneInput, ResendButton } from "@/components/phone-fields";

type Claim = { name: string; /** True when a first name is there; otherwise flags the box and says no. */ check: () => boolean };
const ClaimContext = createContext<Claim>({ name: "", check: () => true });

/**
 * The sign-up box on the card page: one first name for whichever of number or email they use first,
 * above both. Each form sends it along and refuses to go without it. Hidden when the card has a name.
 */
export function ClaimDetails({ initialName, children }: { initialName: string; children: React.ReactNode }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const box = useRef<HTMLInputElement>(null);
  const check = () => {
    if (name.trim()) return true;
    setError("Enter your first name.");
    box.current?.focus();
    return false;
  };
  return (
    <ClaimContext.Provider value={{ name, check }}>
      {!initialName && (
        <div className="px-5 pb-5">
          <Field label="Your first name" htmlFor="claimName" hint="So the café can greet you at the counter." error={error}>
            <Input ref={box} className="h-12" id="claimName" autoComplete="given-name" autoCapitalize="words" maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setError(undefined); }} invalid={!!error} aria-required />
          </Field>
        </div>
      )}
      {children}
    </ClaimContext.Provider>
  );
}

/** Locked card page: email the owner a single-use link that opens the card on this phone. */
export function SendOpenLink({ slug, cardId, maskedEmail, quiet = false }: { slug: string; cardId: string; maskedEmail: string; /** Second choice on the page, after the texted code. */ quiet?: boolean }) {
  const [state, action, pending] = useActionState<OpenLinkState, FormData>(() => sendOpenLink(slug, cardId), {});
  if (state.sentTo) return <p className="text-[15px] text-ok" role="status">Sent to {state.sentTo}. Open the email on this phone and tap the button.</p>;
  return (
    <form action={action} className="flex flex-col gap-2">
      <Button type="submit" variant={quiet ? "secondary" : "ink"} size="lg" loading={pending} className="w-full">Email a link to {maskedEmail}</Button>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

function TestModeNote() {
  return <p className="text-xs text-ink-muted">Test mode: no text is sent. The code is in the server log.</p>;
}

/** A failed resend keeps the code boxes up: the last code still works. */
function keepStep(prev: PhoneState, next: PhoneState): PhoneState {
  return next.step || !prev.step ? next : { ...prev, error: next.error };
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
  const claim = useContext(ClaimContext);
  const [sent, send, sending] = useActionState<PhoneState, FormData>(async (prev, fd) => {
    if (!claim.check()) return prev;
    fd.set("firstName", claim.name);
    return keepStep(prev, await sendPhoneCode(slug, cardId, prev, fd));
  }, {});
  const [checked, check, checking] = useActionState<PhoneState, FormData>(async (prev, fd) => {
    fd.set("firstName", claim.name);
    return confirmPhoneCode(slug, cardId, prev, fd);
  }, {});
  if (sent.step !== "code" || !sent.phone) {
    return (
      <form action={send} className="flex flex-col gap-3" noValidate>
        <div>
          <label htmlFor="phone" className="mb-1.5 block text-sm font-medium text-ink-soft">Mobile number</label>
          <PhoneInput invalid={!!sent.error} describedBy="phone-note" />
          {sent.error && <p className="mt-1.5 text-sm text-danger" role="alert">{sent.error}</p>}
        </div>
        <Button type="submit" variant="ink" size="lg" loading={sending} className="w-full">{cta}</Button>
        <p id="phone-note" className="text-[13px] leading-[1.5] text-ink-muted">One text with a 6-digit code. No marketing texts, ever. Message and data rates may apply.</p>
      </form>
    );
  }
  return (
    <CodeStep sent={sent} send={send} sending={sending} checked={checked} check={check} checking={checking} cta="Confirm">
      <button type="button" onClick={restart} className="py-2 text-ink underline underline-offset-4">Change number</button>
    </CodeStep>
  );
}

type StepAction = (fd: FormData) => void;

/** The code boxes, with the resend underneath. Shared by the card page and the locked page. */
function CodeStep({ sent, send, sending, checked, check, checking, cta, children }: { sent: PhoneState; send: StepAction; sending: boolean; checked: PhoneState; check: StepAction; checking: boolean; cta: string; children?: React.ReactNode }) {
  const phone = sent.phone && <input type="hidden" name="phone" value={sent.phone} />;
  const error = checking ? undefined : checked.error;
  return (
    <div>
      <form action={check} className="flex flex-col gap-3" noValidate>
        <p className="text-[15px] text-ink-soft" role="status">Enter the code we texted to <span className="whitespace-nowrap font-medium text-ink">{sent.display}</span>.</p>
        {phone}
        <CodeInput attempt={checked} invalid={!!error} busy={checking} />
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        {sent.testMode && <TestModeNote />}
        <Button type="submit" variant="ink" size="lg" loading={checking} className="w-full">{cta}</Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <form action={send}>
          {phone}
          <ResendButton sent={sent} sending={sending} />
        </form>
        {children}
      </div>
      {sent.error && <p className="text-sm text-danger" role="alert">{sent.error}</p>}
    </div>
  );
}

/** Locked card page: text a code to the card's own number; the right code opens the card on this phone. */
export function OpenByText({ slug, cardId, maskedPhone }: { slug: string; cardId: string; maskedPhone: string }) {
  const [sent, send, sending] = useActionState<PhoneState, FormData>(async (prev) => keepStep(prev, await sendOpenCode(slug, cardId)), {});
  const [checked, check, checking] = useActionState<PhoneState, FormData>(openWithCode.bind(null, slug, cardId), {});
  if (sent.step !== "code") {
    return (
      <form action={send} className="flex flex-col gap-2">
        <Button type="submit" variant="ink" size="lg" loading={sending} className="w-full">Text a code to {maskedPhone}</Button>
        {sent.error && <p className="text-sm text-danger" role="alert">{sent.error}</p>}
      </form>
    );
  }
  return <CodeStep sent={sent} send={send} sending={sending} checked={checked} check={check} checking={checking} cta="Open my card" />;
}

/** The emailed link lands here; the tap (not the page load) spends it, so mail scanners can't. */
export function OpenHereButton({ slug, cardId, token, label = "Open my card on this phone" }: { slug: string; cardId: string; token: string; label?: string }) {
  const [, action, pending] = useActionState<null, FormData>(async () => { await openCardHere(slug, cardId, token); return null; }, null);
  return (
    <form action={action}>
      <Button type="submit" variant="ink" size="lg" loading={pending} className="w-full">{label}</Button>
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

/** Details for a scan-to-Wallet card. Sends the link that confirms the email (and releases held stamps). */
export function FinishCardForm({ slug, cardId, marketingLabel, gift }: { slug: string; cardId: string; marketingLabel: string; gift: number }) {
  const claim = useContext(ClaimContext);
  const [last, action, pending] = useActionState<FinishState, FormData>(async (prev, fd) => {
    if (!claim.check()) return prev;
    fd.set("firstName", claim.name);
    return finishCardDetails(slug, cardId, prev, fd);
  }, {});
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
      {state.errors?.firstName && <p className="text-sm text-danger" role="alert">{state.errors.firstName}</p>}
      <Field label="Email" htmlFor="email" hint="We'll send a link to confirm it. It also gets your card back if you lose your phone." error={state.errors?.email}>
        <Input className="h-12" id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" invalid={!!state.errors?.email} required />
      </Field>
      <BirthdayFields error={state.errors?.birthday} />
      <label className="flex items-start gap-3 text-[14px] leading-[1.45] text-ink-soft">
        <input type="checkbox" name="marketing" className="mt-0.5 h-5 w-5 flex-none accent-ink" />
        <span>{marketingLabel}</span>
      </label>
      {state.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}
      <Button type="submit" variant="ink" size="lg" loading={pending} className="w-full">{gift === 1 ? "Get my free stamp" : gift > 0 ? `Get my ${gift} free stamps` : "Save my details"}</Button>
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
    <section className="mt-4 rounded-[24px] bg-paper p-5 shadow-[0_24px_40px_-28px_rgba(24,41,31,0.45)] ring-1 ring-line" data-testid="demo-stamper">
            {done ? (
        <>
          <h2 className="text-[24px] leading-[1.15]">That&rsquo;s the punchline</h2>
          <p className="mt-1 text-[15px] leading-[1.55] text-ink-soft">{inWallet ? "Your phone just told you the free drink is ready. " : ""}That&rsquo;s the moment that brings a regular back to the counter.</p>
          <div className="mt-4 flex flex-col gap-2.5">
            <Link href="/start" className={buttonClass("primary", "lg", "w-full")}>Design your caf&eacute;&rsquo;s card</Link>
            <form action={reset}><Button type="submit" variant="secondary" size="lg" loading={resetting} className="w-full">Start again</Button></form>
          </div>
        </>
      ) : (
        <>
          <h2 className="text-[24px] leading-[1.15]">You&rsquo;re the barista now</h2>
          <p className="mt-1 text-[15px] leading-[1.55] text-ink-soft">
            {inWallet
              ? "Tap to stamp your own card, then lock your phone. The stamp lands on your Wallet card in a few seconds."
              : "Add the card to your Wallet below, then come back here and stamp it. The stamp lands on your phone in a few seconds."}
          </p>
          <form action={stamp} className="mt-4">
            <Button type="submit" size="lg" loading={stamping} className="w-full">Give me a stamp</Button>
          </form>
          <p className="mt-2.5 text-center text-[13px] text-ink-muted" role="status">
            {state.error ?? (state.stamps !== undefined ? `Stamped. ${left} to go.` : `${left} more for the free drink.`)}
          </p>
        </>
      )}
    </section>
  );
}

/** On or off, saved the moment it's tapped. `label` is the exact wording the consent log keeps. */
export function OffersSwitch({ slug, cardId, on, label }: { slug: string; cardId: string; on: boolean; label: string }) {
  const [state, action, pending] = useActionState<OffersState, FormData>(() => setCardOffers(slug, cardId, !on), {});
  // Show the new position while it saves.
  const shown = pending ? !on : on;
  return (
    <form action={action}>
      <button type="submit" role="switch" aria-checked={shown} disabled={pending} className="flex w-full items-start gap-4 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/30">
        <span className="flex-1 text-[15px] leading-[1.5] text-ink-soft">{label}</span>
        <span aria-hidden className={`mt-0.5 flex h-8 w-[52px] flex-none items-center rounded-full p-[3px] transition-colors ${shown ? "bg-ok" : "bg-black/20"}`}>
          <span className={`h-[26px] w-[26px] rounded-full bg-white shadow transition-transform ${shown ? "translate-x-5" : ""}`} />
        </span>
      </button>
      {state.error && <p className="mt-2 text-sm text-danger" role="alert">{state.error}</p>}
    </form>
  );
}
