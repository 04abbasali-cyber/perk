"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { backupCardEmail, cardStatus, finishCardDetails, openCardHere, sendOpenLink, type BackupState, type FinishState, type OpenLinkState } from "../../actions";
import { Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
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
      <Button type="submit" loading={pending} className="w-full">{gift > 0 ? `Get my ${gift} free ${gift === 1 ? "stamp" : "stamps"}` : "Save my details"}</Button>
    </form>
  );
}
