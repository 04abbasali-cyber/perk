"use client";

import { useId, useState, type ReactNode } from "react";
import { STAMP_STYLES, type StampStyle } from "@/lib/db/schema";
import { STAMP_STYLE_LABELS } from "@/lib/stamp-icons";
import { REWARD_IDEAS, SWATCHES, type CardDesign } from "@/lib/card-design";
import { contrastRatio, readableOn } from "@/lib/color";
import { StampIcon } from "@/components/stamp-grid";
import { CardPreview } from "./card-preview";

export type DesignErrors = Partial<Record<keyof CardDesign, string>>;

type Props = {
  value: CardDesign;
  onChange: (next: CardDesign) => void;
  errors?: DesignErrors;
  /** Hide the name field when the page asks for it elsewhere. */
  showName?: boolean;
  minStamps?: number;
  maxStamps?: number;
  logoUrl?: string | null;
  /** Post the design with the surrounding form as hidden inputs. */
  hiddenInputs?: boolean;
  /** Extra controls rendered under the built-in ones (logo upload, bonus rewards…). */
  children?: ReactNode;
};

const COUNT_CHIPS = [6, 8, 10, 12];

/**
 * The stamp card designer: name, colour, stamp icon, stamps to reward, reward and head start, with a
 * live wallet-pass preview you can stamp. One component for /start, onboarding and settings.
 */
export function CardDesigner({ value, onChange, errors = {}, showName = true, minStamps = 3, maxStamps = 30, logoUrl, hiddenInputs = false, children }: Props) {
  const id = useId();
  const set = <K extends keyof CardDesign>(k: K, v: CardDesign[K]) => {
    const next = { ...value, [k]: v };
    if (next.welcomeStamps >= next.stampsRequired) next.welcomeStamps = Math.max(0, next.stampsRequired - 1);
    onChange(next);
  };
  const [demo, setDemo] = useState<number | null>(null);
  const shown = demo ?? value.welcomeStamps;
  const [landed, setLanded] = useState<number | null>(null);
  const tryStamp = () => {
    if (shown >= value.stampsRequired) { setDemo(null); setLanded(null); return; }
    setLanded(shown);
    setDemo(shown + 1);
  };
  const custom = !SWATCHES.some((s) => s.hex.toLowerCase() === value.brandColor.toLowerCase());
  const lowContrast = contrastRatio(value.brandColor, readableOn(value.brandColor)) < 4.5;

  return (
    <div className="@container">
    <div className="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] @3xl:gap-12">
      <div className="order-2 space-y-7 @3xl:order-1">
        {showName && (
          <Section label="Café name" htmlFor={`${id}-name`} error={errors.name}>
            <input
              id={`${id}-name`}
              value={value.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Maple & Bean"
              autoComplete="organization"
              maxLength={60}
              className={`h-12 w-full rounded-xl border bg-paper px-4 text-base text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/40 ${errors.name ? "border-danger" : "border-line"}`}
            />
          </Section>
        )}

        <Section label="Card colour" error={errors.brandColor}>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Card colour">
            {SWATCHES.map((s) => {
              const on = s.hex.toLowerCase() === value.brandColor.toLowerCase();
              return (
                <button
                  key={s.hex}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={s.name}
                  title={s.name}
                  onClick={() => set("brandColor", s.hex)}
                  className={`h-10 w-10 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : ""}`}
                  style={{ background: s.hex }}
                />
              );
            })}
            <label
              className={`relative grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-dashed border-ink-muted text-ink-soft transition-transform hover:scale-110 ${custom ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : ""}`}
              style={custom ? { background: value.brandColor, borderStyle: "solid", color: readableOn(value.brandColor) } : undefined}
              title="Your own colour"
            >
              <span aria-hidden className="text-lg leading-none">+</span>
              <span className="sr-only">Your own colour</span>
              <input type="color" value={value.brandColor} onChange={(e) => set("brandColor", e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          </div>
          {lowContrast && <p className="text-sm text-brick">That colour makes the text hard to read. Try a deeper shade.</p>}
        </Section>

        <Section label="Stamp">
          <div className="grid grid-cols-2 gap-2 @sm:grid-cols-4" role="radiogroup" aria-label="Stamp icon">
            {STAMP_STYLES.map((s: StampStyle) => {
              const on = value.stampStyle === s;
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("stampStyle", s)}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-medium transition-colors ${on ? "border-accent bg-accent-soft text-accent" : "border-line bg-paper text-ink-soft hover:border-ink-muted"}`}
                >
                  <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: value.brandColor, color: readableOn(value.brandColor) }}>
                    <StampIcon style={s} className="h-5 w-5" />
                  </span>
                  {STAMP_STYLE_LABELS[s]}
                </button>
              );
            })}
          </div>
        </Section>

        <Section label="Stamps to earn the reward" error={errors.stampsRequired}>
          <div className="flex flex-wrap items-center gap-2">
            {COUNT_CHIPS.filter((n) => n >= minStamps && n <= maxStamps).map((n) => (
              <Chip key={n} on={value.stampsRequired === n} onClick={() => { set("stampsRequired", n); setDemo(null); }}>{n}</Chip>
            ))}
            <span className="ml-1 inline-flex items-center rounded-full border border-line bg-paper">
              <button type="button" aria-label="One fewer stamp" className="h-10 w-10 text-lg text-ink-soft disabled:opacity-30" disabled={value.stampsRequired <= minStamps} onClick={() => { set("stampsRequired", value.stampsRequired - 1); setDemo(null); }}>−</button>
              <span className="w-8 text-center font-mono text-sm" aria-live="polite">{value.stampsRequired}</span>
              <button type="button" aria-label="One more stamp" className="h-10 w-10 text-lg text-ink-soft disabled:opacity-30" disabled={value.stampsRequired >= maxStamps} onClick={() => { set("stampsRequired", value.stampsRequired + 1); setDemo(null); }}>+</button>
            </span>
          </div>
          <p className="text-sm text-ink-muted">Ten is the classic. Fewer feels generous; more suits cheaper items.</p>
        </Section>

        <Section label="The reward" htmlFor={`${id}-reward`} error={errors.rewardText}>
          <input
            id={`${id}-reward`}
            value={value.rewardText}
            onChange={(e) => set("rewardText", e.target.value)}
            maxLength={80}
            className={`h-12 w-full rounded-xl border bg-paper px-4 text-base text-ink focus:outline-none focus:ring-2 focus:ring-accent/40 ${errors.rewardText ? "border-danger" : "border-line"}`}
          />
          <div className="flex flex-wrap gap-2">
            {REWARD_IDEAS.filter((r) => r !== value.rewardText).slice(0, 3).map((r) => (
              <button key={r} type="button" onClick={() => set("rewardText", r)} className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm text-ink-soft hover:border-ink-muted hover:text-ink">{r}</button>
            ))}
          </div>
        </Section>

        <Section label="Head start">
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3].filter((n) => n < value.stampsRequired).map((n) => (
              <Chip key={n} on={value.welcomeStamps === n} onClick={() => { set("welcomeStamps", n); setDemo(null); }}>{n === 0 ? "None" : `${n} free`}</Chip>
            ))}
          </div>
          <p className="text-sm text-ink-muted">Stamps a new card starts with. A card that&rsquo;s already started gets finished more often; 2 is a good default.</p>
        </Section>

        {children}
      </div>

      <div className="order-1 @3xl:order-2">
        <div className="@3xl:sticky @3xl:top-8">
          <CardPreview design={value} stamps={shown} logoUrl={logoUrl} justStamped={landed} className="mx-auto max-w-[380px]" />
          <div className="mx-auto mt-4 flex max-w-[380px] items-center justify-between gap-3 text-sm">
            <p className="text-ink-muted">{shown >= value.stampsRequired ? "Free drink earned." : "Live preview"}</p>
            <button type="button" onClick={tryStamp} className="rounded-full border border-line bg-paper px-4 py-2 font-medium text-ink hover:border-ink-muted">
              {shown >= value.stampsRequired ? "Start over" : "Try a stamp"}
            </button>
          </div>
        </div>
      </div>

      {hiddenInputs && (
        <>
          <input type="hidden" name="name" value={value.name} />
          <input type="hidden" name="brandColor" value={value.brandColor} />
          <input type="hidden" name="stampStyle" value={value.stampStyle} />
          <input type="hidden" name="stampsRequired" value={value.stampsRequired} />
          <input type="hidden" name="rewardText" value={value.rewardText} />
          <input type="hidden" name="welcomeStamps" value={value.welcomeStamps} />
        </>
      )}
    </div>
    </div>
  );
}

function Section({ label, htmlFor, error, children }: { label: string; htmlFor?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-3">
      {htmlFor ? <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">{label}</label> : <p className="text-sm font-semibold text-ink">{label}</p>}
      {children}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`h-10 min-w-12 rounded-full border px-4 text-sm font-medium transition-colors ${on ? "border-accent bg-accent text-accent-ink" : "border-line bg-paper text-ink-soft hover:border-ink-muted hover:text-ink"}`}>
      {children}
    </button>
  );
}
