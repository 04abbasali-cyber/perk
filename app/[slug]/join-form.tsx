"use client";

import { useActionState } from "react";
import type { Platform } from "@/lib/ua";
import { AppleWalletBadge, GoogleWalletBadge } from "@/components/wallet-badges";
import { Input, Select } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import type { JoinState } from "./actions";
import { GoogleLink, OrDivider } from "@/components/google-button";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Props = {
  action: (prev: JoinState, formData: FormData) => Promise<JoinState>;
  platform: Platform;
  /** Exact checkbox wording; the server stores the same strings with the consent record. */
  termsLabel: string;
  marketingLabel: string;
  /** Web card only: the wallet buttons live outside the form (one-tap /add). */
  webOnly?: boolean;
  /** "Continue with Google" start link, when Google sign-in is on. */
  googleHref?: string;
};

/**
 * Sign-up: first name, email, optional birthday, the terms box and a separate, unticked offers box.
 * The wallet badges are the submit buttons, so choosing a wallet both signs up and opens the pass.
 */
export function JoinForm({ action, platform, termsLabel, marketingLabel, webOnly = false, googleHref }: Props) {
  const [last, formAction, pending] = useActionState<JoinState, FormData>(action, {});
  // Errors from the last try shouldn't sit on screen while the corrected form is sending.
  const state: JoinState = pending ? { ...last, errors: undefined, error: undefined } : last;
  const v = state.values;

  if (state.sentTo) {
    return (
      <div className="rounded-2xl border border-line bg-white p-5" role="status">
        <p className="text-[17px] font-semibold tracking-[-0.01em]">You already have a card here</p>
        <p className="mt-1.5 text-[14.5px] leading-[1.55] text-ink-soft">We&rsquo;ve emailed a link to {state.sentTo}. Open it on this phone to get your card back, stamps and all.</p>
      </div>
    );
  }

  const apple = (
    <button key="apple" type="submit" name="platform" value="apple" disabled={pending} className="flex justify-center transition-transform active:scale-[0.98] disabled:opacity-60" aria-label="Add to Apple Wallet">
      <AppleWalletBadge height={56} />
    </button>
  );
  const google = (
    <button key="google" type="submit" name="platform" value="google" disabled={pending} className="flex justify-center transition-transform active:scale-[0.98] disabled:opacity-60" aria-label="Add to Google Wallet">
      <GoogleWalletBadge height={56} />
    </button>
  );
  const wallets = webOnly ? [] : platform === "ios" ? [apple] : platform === "android" ? [google] : [apple, google];

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {googleHref && (
        <>
          <div className="flex flex-col gap-2">
            <GoogleLink href={googleHref} />
            <p className="text-center text-[12.5px] leading-[1.5] text-ink-muted">
              Fills in your name and email for you. By continuing you agree to the <a href="/terms" target="_blank" className="underline">terms</a> and <a href="/privacy" target="_blank" className="underline">privacy policy</a>.
            </p>
          </div>
          <OrDivider />
        </>
      )}
      <Field label="First name" htmlFor="firstName" error={state.errors?.firstName}>
        <Input id="firstName" name="firstName" autoComplete="given-name" autoCapitalize="words" maxLength={40} defaultValue={v?.firstName} invalid={!!state.errors?.firstName} required />
      </Field>
      <Field label="Email" htmlFor="email" hint="So you can get your card back if you lose your phone." error={state.errors?.email}>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" defaultValue={v?.email} invalid={!!state.errors?.email} required />
      </Field>

      <fieldset className="space-y-1.5">
        <legend className="mb-1.5 block text-sm font-medium text-ink-soft">
          Birthday <span className="font-normal text-ink-muted">(optional, for a birthday treat)</span>
        </legend>
        <div className="grid grid-cols-[1fr_6.5rem] gap-2.5">
          <Select name="birthMonth" aria-label="Birthday month" defaultValue={v?.birthMonth ?? ""}>
            <option value="">Month</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
          <Select name="birthDay" aria-label="Birthday day" defaultValue={v?.birthDay ?? ""}>
            <option value="">Day</option>
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </Select>
        </div>
        {state.errors?.birthday && <p className="text-sm text-danger">{state.errors.birthday}</p>}
      </fieldset>

      <div className="flex flex-col gap-3 pt-1">
        <label className="flex items-start gap-3 text-[14px] leading-[1.45] text-ink-soft">
          <input type="checkbox" name="terms" className="mt-0.5 h-5 w-5 flex-none accent-ink" required aria-invalid={!!state.errors?.terms || undefined} />
          <span>
            {termsLabel}{" "}
            <a href="/terms" target="_blank" className="underline">Terms</a> · <a href="/privacy" target="_blank" className="underline">Privacy</a>
          </span>
        </label>
        {state.errors?.terms && <p className="-mt-1 pl-8 text-sm text-danger">{state.errors.terms}</p>}
        <label className="flex items-start gap-3 text-[14px] leading-[1.45] text-ink-soft">
          <input type="checkbox" name="marketing" className="mt-0.5 h-5 w-5 flex-none accent-ink" defaultChecked={v?.marketing ?? false} />
          <span>{marketingLabel}</span>
        </label>
      </div>

      {state.error && <p className="text-sm text-danger" role="alert">{state.error}</p>}

      <div className="flex flex-col gap-2.5 pt-2">
        {wallets}
        <button
          type="submit"
          name="platform"
          value="web"
          disabled={pending}
          className="flex h-[54px] w-full items-center justify-center rounded-[14px] border border-line bg-white text-[15.5px] font-semibold text-ink transition-colors hover:border-ink-muted hover:bg-surface-muted disabled:opacity-60"
        >
          {pending ? "Creating your card…" : "Save as web card"}
        </button>
      </div>
    </form>
  );
}
