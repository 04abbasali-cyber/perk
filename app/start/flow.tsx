"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CardDesigner } from "@/components/card-designer/designer";
import { CardPreview } from "@/components/card-designer/card-preview";
import { BrandLogo } from "@/components/brand-logo";
import { DEFAULT_DESIGN, type CardDesign } from "@/lib/card-design";
import { slugify } from "@/lib/slug";
import type { StampMode } from "@/lib/db/schema";
import { checkSlug, createShopFromFlow, saveDraftAndContinueWithGoogle, saveDraftAndSendLink, type FlowState, type SlugCheck } from "./actions";
import { GoogleButton, OrDivider } from "@/components/google-button";

export type FlowSeed = { design: CardDesign; slug?: string; stampMode?: StampMode };

type Props = {
  appHost: string;
  /** Signed-in owners finish by creating the café; visitors finish by saving with their email. */
  signedIn: boolean;
  /** Starting point: a saved draft, a carousel preset, or nothing. */
  seed?: FlowSeed | null;
  /** True when the seed came from the URL (?style=), so it wins over a half-finished design in this browser. */
  seedFromUrl?: boolean;
  /** Step to open on, e.g. the review step when a saved draft is waiting. */
  startAt?: 0 | 1 | 2;
  /** Offer "Continue with Google" on the save step. */
  google?: boolean;
};

const STEPS = ["Design", "Your link", "Save"] as const;
const STORE_KEY = "punchline:start:v1";
type Stored = { design: CardDesign; slug: string; slugTouched: boolean; mode: StampMode; step: number };

const noop = () => () => {};
/** Render nothing on the server: the flow restores progress from this browser's storage. */
export function StartFlow(props: Props) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return <div className="min-h-[70vh]" aria-busy />;
  return <Flow {...props} />;
}

function readStored(): Stored | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function Flow({ appHost, signedIn, seed, seedFromUrl = false, startAt, google = false }: Props) {
  // Progress in this browser only matters before there's a saved draft; a draft or preset seeds the rest.
  const [initial] = useState(() => {
    const stored = !signedIn ? readStored() : null;
    // Older saved progress predates some design fields; fill them from the defaults.
    if (stored && !seedFromUrl) return { ...stored, design: { ...DEFAULT_DESIGN, ...stored.design } };
    const design = { ...DEFAULT_DESIGN, ...(seed?.design ?? {}), name: seed?.design.name || stored?.design.name || "" };
    return { design, slug: seed?.slug ?? "", slugTouched: Boolean(seed?.slug), mode: seed?.stampMode ?? "barista", step: startAt ?? 0 } satisfies Stored;
  });
  const [design, setDesign] = useState<CardDesign>(initial.design);
  const [step, setStep] = useState<number>(Math.min(initial.step, 2));
  const [slugTouched, setSlugTouched] = useState(initial.slugTouched);
  const [manualSlug, setManualSlug] = useState(initial.slug);
  const slug = slugTouched ? manualSlug : slugify(design.name);
  const [mode, setMode] = useState<StampMode>(initial.mode);
  const [nameError, setNameError] = useState<string | null>(null);
  const [attention, setAttention] = useState(0);
  const [slugCheck, setSlugCheck] = useState<SlugCheck & { for: string } | null>(null);

  const [draftState, saveAction, saving] = useActionState<FlowState, FormData>(saveDraftAndSendLink, {});
  const [createState, createAction, creating] = useActionState<FlowState, FormData>(createShopFromFlow, {});
  const [googleState, googleAction, googling] = useActionState<FlowState, FormData>(saveDraftAndContinueWithGoogle, {});
  // Whichever visitor action ran last owns the errors.
  const [via, setVia] = useState<"email" | "google">("email");
  const visitorState = via === "google" ? googleState : draftState;
  const state = signedIn ? createState : visitorState;
  const errors = state.errors ?? {};

  // Keep progress so a refresh or a detour to the homepage doesn't lose the design.
  useEffect(() => {
    if (signedIn || draftState.sentTo) return;
    const data: Stored = { design, slug: manualSlug, slugTouched, mode, step };
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch { /* private mode */ }
  }, [design, manualSlug, slugTouched, mode, step, signedIn, draftState.sentTo]);
  useEffect(() => {
    if (draftState.sentTo) try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
  }, [draftState.sentTo]);

  // Live availability for the café link.
  useEffect(() => {
    if (slug.length < 3) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await checkSlug(slug).catch(() => ({ ok: true }));
      if (live) setSlugCheck({ ...r, for: slug });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [slug]);
  const slugStatus = slugCheck?.for === slug ? slugCheck : null;

  // Server-side errors send the owner back to the step that has the problem.
  const lastErrors = useRef<FlowState["errors"]>(undefined);
  useEffect(() => {
    if (!state.errors || state.errors === lastErrors.current) return;
    lastErrors.current = state.errors;
    const k = Object.keys(state.errors);
    const t = setTimeout(() => {
      if (k.some((x) => ["name", "brandColor", "stampStyle", "pattern", "stampLook", "stampColor", "logoUrl", "coverUrl", "photoMood", "stampImageUrl", "stampsRequired", "rewardText", "welcomeStamps"].includes(x))) setStep(0);
      else if (k.includes("slug") || k.includes("stampMode")) setStep(1);
    }, 0);
    return () => clearTimeout(t);
  }, [state.errors]);

  const top = useRef<HTMLDivElement>(null);
  const go = (n: number) => {
    setStep(n);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const next = () => {
    if (step === 0) {
      if (design.name.trim().length < 2) { setNameError("Add your café's name to continue."); setAttention((n) => n + 1); return; }
      setNameError(null);
    }
    if (step === 1 && (slug.length < 3 || slugStatus?.ok === false)) return;
    go(step + 1);
  };

  if (draftState.sentTo) return <Sent email={draftState.sentTo} design={design} />;

  const hidden = (
    <>
      <input type="hidden" name="name" value={design.name} />
      <input type="hidden" name="brandColor" value={design.brandColor} />
      <input type="hidden" name="stampStyle" value={design.stampStyle} />
      <input type="hidden" name="pattern" value={design.pattern} />
      <input type="hidden" name="stampLook" value={design.stampLook} />
      <input type="hidden" name="stampColor" value={design.stampColor ?? ""} />
      <input type="hidden" name="logoUrl" value={design.logoUrl ?? ""} />
      <input type="hidden" name="coverUrl" value={design.coverUrl ?? ""} />
      <input type="hidden" name="photoMood" value={design.photoMood} />
      <input type="hidden" name="stampImageUrl" value={design.stampImageUrl ?? ""} />
      <input type="hidden" name="stampsRequired" value={design.stampsRequired} />
      <input type="hidden" name="rewardText" value={design.rewardText} />
      <input type="hidden" name="welcomeStamps" value={design.welcomeStamps} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="stampMode" value={mode} />
      <input type="hidden" name="customerScanCooldownMin" value={15} />
    </>
  );

  return (
    <div ref={top} className="mx-auto w-full max-w-6xl scroll-mt-4 px-5 pb-32 pt-6 sm:px-8 lg:pb-16">
      <header className="flex items-center justify-between gap-4">
        <Link href="/" aria-label="Punchline home"><BrandLogo size="sm" /></Link>
        {!signedIn && <Link href="/login" className="text-sm text-ink-soft hover:text-ink">Have an account? <span className="underline">Sign in</span></Link>}
      </header>

      <Progress step={step} onJump={(n) => n < step && go(n)} />

      {step === 0 && (
        <StepHead title="Design your stamp card" sub={signedIn ? "Change anything you like. It all stays editable in Settings." : "About a minute. No account needed until you save."} />
      )}
      {step === 1 && <StepHead title="Where customers find you" sub="Your card gets its own link and a QR for the counter." />}
      {step === 2 && (signedIn
        ? <StepHead title="Looks good? Go live." sub="Your card, your link, ready for the counter. You can change the design any time." />
        : <StepHead title="Save your card" sub="We'll email you a link to finish setting up. No password, no payment details." />)}

      <div className="mt-8">
        {step === 0 && (
          <CardDesigner value={design} onChange={(d) => { setDesign(d); if (nameError && d.name.trim().length >= 2) setNameError(null); }} errors={{ ...pick(errors, ["brandColor", "stampsRequired", "rewardText", "welcomeStamps"]), name: nameError ?? errors.name }} minStamps={5} maxStamps={20} attention={attention} />
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:gap-12">
            <div className="space-y-8">
              <div className="space-y-3">
                <label htmlFor="slug" className="block text-sm font-semibold">Your card&rsquo;s link</label>
                <div className={`flex h-12 items-center overflow-hidden rounded-xl border bg-paper focus-within:ring-2 focus-within:ring-accent/40 ${slugStatus?.ok === false || errors.slug ? "border-danger" : "border-line"}`}>
                  <span className="hidden h-full items-center border-r border-line bg-cream px-3 text-sm text-ink-muted sm:flex">{appHost}/</span>
                  <input id="slug" value={slug} onChange={(e) => { setSlugTouched(true); setManualSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); }} className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-[15px] focus:outline-none" placeholder="maple-and-bean" autoCapitalize="none" spellCheck={false} />
                  <span className="pr-3 text-sm" aria-live="polite">
                    {slug.length >= 3 && slugStatus?.ok && <span className="text-ok">✓ Available</span>}
                  </span>
                </div>
                {slugStatus?.ok === false ? <p className="text-sm text-danger">{slugStatus.message}</p> : errors.slug ? <p className="text-sm text-danger">{errors.slug}</p> : <p className="text-sm text-ink-muted">Printed on your counter stand. It can&rsquo;t be changed later.</p>}
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold">How stamps get added</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <ModeCard on={mode === "barista"} onClick={() => setMode("barista")} title="Staff scan the card" tag="Recommended" body="Your team scans the customer's pass with any phone. Nobody can stamp themselves." />
                  <ModeCard on={mode === "customer"} onClick={() => setMode("customer")} title="Customers scan a QR" body="A QR on the counter. Customers scan it after paying, once per visit." />
                </div>
              </div>
            </div>
            <aside className="hidden lg:block"><div className="sticky top-8"><CardPreview design={design} className="mx-auto max-w-[380px]" /></div></aside>
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:gap-12">
            <div className="order-2 lg:order-1">
              <dl className="divide-y divide-line rounded-2xl border border-line bg-paper">
                <Summary label="Café" value={design.name} onEdit={() => go(0)} />
                <Summary label="Card" value={`${design.stampsRequired} stamps · ${design.rewardText}${design.welcomeStamps ? ` · starts with ${design.welcomeStamps}` : ""}`} onEdit={() => go(0)} />
                <Summary label="Link" value={`${appHost}/${slug}`} mono onEdit={() => go(1)} />
                <Summary label="Stamping" value={mode === "barista" ? "Staff scan the card" : "Customers scan a QR"} onEdit={() => go(1)} />
              </dl>

              {signedIn ? (
                <form action={createAction} className="mt-8 space-y-6">
                  {hidden}
                  <SubmitRow back={() => go(1)} label="Create my card" pending={creating} />
                </form>
              ) : (
                <form action={saveAction} onSubmit={(e) => setVia(((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "google" ? "google" : "email")} className="mt-8 space-y-6">
                  {hidden}
                  {google && (
                    <>
                      <GoogleButton formAction={googleAction} pending={googling} />
                      <OrDivider />
                    </>
                  )}
                  <div className="space-y-2">
                    <label htmlFor="email" className="block text-sm font-semibold">Your email</label>
                    <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@yourcafe.com" className={`h-12 w-full rounded-xl border bg-paper px-4 text-base focus:outline-none focus:ring-2 focus:ring-accent/40 ${errors.email ? "border-danger" : "border-line"}`} />
                    {errors.email ? <p className="text-sm text-danger">{errors.email}</p> : <p className="text-sm text-ink-muted">Your 60-day pilot is free. We&rsquo;ll never share your email.</p>}
                  </div>
                  <SubmitRow back={() => go(1)} label="Email me my link" pending={saving || googling} />
                  <p className="text-xs text-ink-muted">By continuing you agree to our <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</p>
                </form>
              )}
            </div>
            <aside className="order-1 lg:order-2"><div className="lg:sticky lg:top-8"><CardPreview design={design} className="mx-auto max-w-[380px]" /></div></aside>
          </div>
        )}
      </div>

      {step < 2 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-cream/95 px-5 py-3 backdrop-blur lg:static lg:mt-10 lg:border-0 lg:bg-transparent lg:p-0">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            {step > 0 ? <button type="button" onClick={() => go(step - 1)} className="h-12 rounded-full px-5 text-ink-soft hover:text-ink">Back</button> : <span />}
            <button type="button" onClick={next} disabled={step === 1 && (slug.length < 3 || slugStatus?.ok === false)} className="h-12 rounded-full bg-accent px-7 font-medium text-accent-ink transition-colors hover:bg-[#173b2c] disabled:opacity-50">
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function pick<T extends Record<string, string>>(o: T, keys: string[]): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k))) as Partial<T>;
}

/** Three strokes, one per step, with the words always there (a bare number says nothing on a phone). */
function Progress({ step, onJump }: { step: number; onJump: (n: number) => void }) {
  return (
    <ol className="mt-7 grid max-w-xl grid-cols-3 gap-2" aria-label="Progress">
      {STEPS.map((s, i) => (
        <li key={s}>
          <button type="button" onClick={() => onJump(i)} disabled={i >= step} aria-current={i === step ? "step" : undefined} className="group block w-full py-2 text-left disabled:cursor-default">
            <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line"><span className={`block h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-out ${i <= step ? "scale-x-100" : "scale-x-0"}`} /></span>
            <span className={`mt-2 block text-[14px] ${i === step ? "font-semibold text-accent" : i < step ? "text-ink-soft group-hover:underline" : "text-ink-muted"}`}>{s}{i < step && <span className="sr-only"> (done)</span>}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function StepHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mt-6 max-w-2xl">
      <h1 className="text-[clamp(1.9rem,4vw,2.8rem)] leading-[1.05] text-accent">{title}</h1>
      <p className="mt-2 text-lg text-ink-soft">{sub}</p>
    </div>
  );
}

function ModeCard({ on, onClick, title, body, tag }: { on: boolean; onClick: () => void; title: string; body: string; tag?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={`rounded-2xl border p-4 text-left transition-colors ${on ? "border-accent bg-accent-soft/60 ring-1 ring-accent" : "border-line bg-paper hover:border-ink-muted"}`}>
      <span className="flex items-center justify-between gap-2">
        <span className="font-medium">{title}</span>
        {tag && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-ink">{tag}</span>}
      </span>
      <span className="mt-1 block text-sm text-ink-soft">{body}</span>
    </button>
  );
}

function Summary({ label, value, onEdit, mono }: { label: string; value: string; onEdit: () => void; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</dt>
        <dd className={`truncate ${mono ? "font-mono text-sm" : ""}`}>{value}</dd>
      </div>
      <button type="button" onClick={onEdit} className="flex-none text-sm text-accent underline-offset-4 hover:underline">Edit</button>
    </div>
  );
}

function SubmitRow({ back, label, pending }: { back: () => void; label: string; pending: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <button type="button" onClick={back} className="h-12 rounded-full px-5 text-ink-soft hover:text-ink">Back</button>
      <button type="submit" disabled={pending} className="h-12 rounded-full bg-accent px-7 font-medium text-accent-ink transition-colors hover:bg-[#173b2c] disabled:opacity-60">
        {pending ? "One moment…" : label}
      </button>
    </div>
  );
}

function Sent({ email, design }: { email: string; design: CardDesign }): ReactNode {
  return (
    <div className="mx-auto grid min-h-[80vh] w-full max-w-5xl items-center gap-12 px-5 py-12 sm:px-8 lg:grid-cols-[1fr_360px]">
      <div>
        <Link href="/" aria-label="Punchline home"><BrandLogo size="sm" /></Link>
        <h1 className="mt-10 text-[clamp(1.9rem,4vw,2.8rem)] leading-[1.05] text-accent">Check your inbox</h1>
        <p className="mt-3 max-w-md text-lg text-ink-soft">We sent a link to <span className="font-medium text-ink">{email}</span>. Open it on any device and your card will be waiting, ready to go live.</p>
        <p className="mt-4 max-w-md text-sm text-ink-muted">Nothing after a minute? Check spam or Promotions. The link works once and lasts 24 hours.</p>
      </div>
      <CardPreview design={design} className="mx-auto w-full max-w-[360px] rotate-2" />
    </div>
  );
}
