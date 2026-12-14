"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { CARD_PATTERNS, PHOTO_MOODS, STAMP_LOOKS, STAMP_STYLES, type StampStyle } from "@/lib/db/schema";
import { STAMP_STYLE_LABELS } from "@/lib/stamp-icons";
import { INKS, LOOKS, PATTERN_LABELS, PHOTO_MOOD_LABELS, REWARD_IDEAS, initialsFor, STAMP_LOOK_LABELS, SWATCHES, lookOf, sameLook, type CardDesign, type CardLook } from "@/lib/card-design";
import { renderCardArtSvg, renderPatternSwatchSvg, resolveStampInk, stampSurface } from "@/lib/card-art";
import { contrastRatio, readableOn, shadeHex } from "@/lib/color";
import { logoColour } from "@/lib/client-image";
import { StampIcon } from "@/components/stamp-grid";
import { CardPreview } from "./card-preview";
import { PillButton, Spinner, useImageUpload } from "./image-upload";

export type DesignErrors = Partial<Record<keyof CardDesign, string>>;

type Props = {
  value: CardDesign;
  onChange: (next: CardDesign) => void;
  errors?: DesignErrors;
  /** Hide the name field when the page asks for it elsewhere. */
  showName?: boolean;
  minStamps?: number;
  maxStamps?: number;
  /** 1-based positions that bank a bonus reward. */
  milestones?: number[];
  /** Post the design with the surrounding form as hidden inputs. */
  hiddenInputs?: boolean;
  /** Extra controls rendered under the built-in ones (logo upload, bonus rewards…). */
  children?: ReactNode;
};

const COUNT_CHIPS = [6, 8, 10, 12];

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * The stamp card designer. Pick a ready-made look in one tap, or make it yours: colour, pattern or
 * photo, stamp icon, stamp style and ink. Then the reward. A live wallet-pass preview you can stamp
 * sits alongside. One component for /start, onboarding and settings.
 */
export function CardDesigner({ value, onChange, errors = {}, showName = true, minStamps = 3, maxStamps = 30, milestones, hiddenInputs = false, children }: Props) {
  const id = useId();
  const uid = id.replace(/[^a-zA-Z0-9]/g, "");
  const set = <K extends keyof CardDesign>(k: K, v: CardDesign[K]) => {
    const next = { ...value, [k]: v };
    if (next.welcomeStamps >= next.stampsRequired) next.welcomeStamps = Math.max(0, next.stampsRequired - 1);
    onChange(next);
  };
  const setLook = (look: CardLook) => onChange({ ...value, ...look });

  // Uploads finish after the owner may have changed other things, so apply them to the latest design.
  const latest = useRef(value);
  useEffect(() => { latest.current = value; });
  const patch = (p: Partial<CardDesign>) => onChange({ ...latest.current, ...p });
  // Switching to a pattern or an icon keeps the uploaded image one tap away.
  const [lastCover, setLastCover] = useState(value.coverUrl);
  const [lastStamp, setLastStamp] = useState(value.stampImageUrl !== value.logoUrl ? value.stampImageUrl : null);
  const [logoHue, setLogoHue] = useState<string | null>(null);
  const logoUp = useImageUpload("logo", async (url, file) => {
    patch({ logoUrl: url });
    setLogoHue(await logoColour(file, (h) => contrastRatio(h, "#ffffff") >= 4.5, (h) => shadeHex(h, -0.12)));
  });
  const coverUp = useImageUpload("cover", (url) => { setLastCover(url); patch({ coverUrl: url }); });
  const stampUp = useImageUpload("stamp", (url) => { setLastStamp(url); patch({ stampImageUrl: url }); });
  const usingLogoStamp = !!value.stampImageUrl && value.stampImageUrl === value.logoUrl;
  const usingOwnStamp = !!value.stampImageUrl && !usingLogoStamp;
  const [demo, setDemo] = useState<number | null>(null);
  const shown = demo ?? value.welcomeStamps;
  const [landed, setLanded] = useState<number | null>(null);
  const tryStamp = () => {
    if (shown >= value.stampsRequired) { setDemo(null); setLanded(null); return; }
    setLanded(shown);
    setDemo(shown + 1);
  };
  const surprise = () => {
    let next: CardLook;
    do {
      const stampLook = pick(STAMP_LOOKS);
      next = { brandColor: pick(SWATCHES).hex, pattern: pick(CARD_PATTERNS.filter((p) => p !== "none")), stampStyle: pick(STAMP_STYLES), stampLook, stampColor: stampLook === "floating" ? pick([null, ...INKS.slice(0, 5).map((i) => i.hex)]) : null };
    } while (sameLook(next, lookOf(value)));
    setLook(next);
  };

  const custom = !SWATCHES.some((s) => s.hex.toLowerCase() === value.brandColor.toLowerCase());
  const lowContrast = contrastRatio(value.brandColor, readableOn(value.brandColor)) < 4.5;
  const ink = resolveStampInk(value);
  const surface = stampSurface(value);
  const faintInk = contrastRatio(ink, surface) < 2;
  const customInk = !!value.stampColor && !INKS.some((i) => i.hex === value.stampColor?.toLowerCase());
  const current = lookOf(value);

  const lookArt = useMemo(
    () => LOOKS.map((l) => renderCardArtSvg({ ...l.look, stamps: 5, total: 8, idPrefix: `lk${uid}${l.key}` })),
    [uid],
  );
  const looksArt = useMemo(
    () => Object.fromEntries(STAMP_LOOKS.map((sl) => [sl, renderCardArtSvg({ ...current, stampLook: sl, stamps: 2, total: 3, width: 180, height: 70, coverHref: value.coverUrl, photoMood: value.photoMood, stampImageHref: value.stampImageUrl, idPrefix: `sl${uid}${sl}` })])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, current.brandColor, current.pattern, current.stampStyle, current.stampColor, value.coverUrl, value.photoMood, value.stampImageUrl],
  );

  return (
    <div className="@container">
    <div className="grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] @3xl:gap-12">
      <div className="order-2 space-y-8 @3xl:order-1">
        <Section
          label="Start from a look"
          aside={<button type="button" onClick={surprise} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink-soft hover:border-ink-muted hover:text-ink"><span aria-hidden>✦</span> Surprise me</button>}
        >
          <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4" role="radiogroup" aria-label="Card look">
            {LOOKS.map((l, i) => {
              const on = sameLook(l.look, current);
              return (
                <button
                  key={l.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setLook(l.look)}
                  className={`group rounded-2xl border p-1.5 pb-2 text-left transition-colors ${on ? "border-accent bg-accent-soft" : "border-line bg-paper hover:border-ink-muted"}`}
                >
                  <span className="block overflow-hidden rounded-xl [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: lookArt[i] }} />
                  <span className={`mt-1.5 block px-1 text-xs font-medium ${on ? "text-accent" : "text-ink-soft group-hover:text-ink"}`}>{l.name}</span>
                </button>
              );
            })}
          </div>
        </Section>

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

        <div className="space-y-7 rounded-3xl border border-line bg-paper/60 p-5">
          <div>
            <p className="font-heading text-lg text-ink">Make it yours</p>
            <p className="text-sm text-ink-muted">Every choice shows on the card straight away.</p>
          </div>

          <Section label="Logo" error={logoUp.error ?? undefined}>
            <div className="flex items-center gap-4">
              <span className="grid h-16 w-16 flex-none place-items-center overflow-hidden rounded-2xl border border-line bg-white font-heading text-lg text-ink-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {value.logoUrl ? <img src={value.logoUrl} alt="Your logo" className="h-full w-full object-contain p-1.5" /> : initialsFor(value.name) || "☕"}
              </span>
              <div className="space-y-1.5">
                <div className="flex flex-wrap gap-2">
                  <PillButton onClick={logoUp.open} disabled={logoUp.busy}>
                    {logoUp.busy ? <><Spinner /> Uploading…</> : value.logoUrl ? "Change logo" : "Upload your logo"}
                  </PillButton>
                  {value.logoUrl && !logoUp.busy && <PillButton tone="quiet" onClick={() => patch({ logoUrl: null, ...(usingLogoStamp ? { stampImageUrl: null } : {}) })}>Remove</PillButton>}
                </div>
                <p className="text-sm text-ink-muted">{value.logoUrl ? "Shown at the top of every card." : "Square PNG or SVG works best. Without one, your initials go on the card."}</p>
              </div>
            </div>
            {logoUp.field}
          </Section>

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
                    className={`h-9 w-9 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : ""}`}
                    style={{ background: s.hex }}
                  />
                );
              })}
              <ColourWell value={value.brandColor} on={custom && value.brandColor.toLowerCase() !== logoHue} onChange={(hex) => set("brandColor", hex)} label="Your own colour" />
              {logoHue && !SWATCHES.some((s) => s.hex === logoHue) && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={value.brandColor.toLowerCase() === logoHue}
                  onClick={() => set("brandColor", logoHue)}
                  className={`inline-flex h-9 items-center gap-2 rounded-full border pl-1 pr-3.5 text-sm font-medium transition-colors ${value.brandColor.toLowerCase() === logoHue ? "border-accent bg-accent-soft text-accent" : "border-line bg-paper text-ink-soft hover:border-ink-muted"}`}
                >
                  <span className="h-7 w-7 rounded-full" style={{ background: logoHue }} />
                  Match my logo
                </button>
              )}
            </div>
            {lowContrast && <p className="text-sm text-brick">That colour makes the text hard to read. Try a deeper shade.</p>}
          </Section>

          <Section label="Background">
            <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Background">
              <button
                type="button"
                role="radio"
                aria-checked={!!value.coverUrl}
                onClick={() => (lastCover && !value.coverUrl ? patch({ coverUrl: lastCover }) : coverUp.open())}
                disabled={coverUp.busy}
                className="group flex w-16 flex-col items-center gap-1 text-[11px] font-medium"
              >
                <span
                  className={`grid h-12 w-16 place-items-center overflow-hidden rounded-xl bg-cover bg-center transition-transform group-hover:scale-105 ${value.coverUrl ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : lastCover ? "ring-1 ring-line" : "border border-dashed border-ink-muted bg-paper text-ink-soft"}`}
                  style={lastCover ? { backgroundImage: `url("${lastCover}")` } : undefined}
                >
                  {coverUp.busy ? <Spinner className="h-5 w-5 text-ink" /> : !lastCover && <CameraIcon />}
                </span>
                <span className={value.coverUrl ? "text-ink" : "text-ink-muted group-hover:text-ink"}>{lastCover ? "Your photo" : "Add photo"}</span>
              </button>
              {CARD_PATTERNS.map((p) => {
                const on = value.pattern === p && !value.coverUrl;
                return (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => patch({ pattern: p, coverUrl: null })}
                    className="group flex w-16 flex-col items-center gap-1 text-[11px] font-medium"
                  >
                    <span
                      className={`block h-12 w-16 overflow-hidden rounded-xl transition-transform group-hover:scale-105 [&>svg]:h-full [&>svg]:w-full ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : "ring-1 ring-line"}`}
                      dangerouslySetInnerHTML={{ __html: renderPatternSwatchSvg(p, value.brandColor, `ps${uid}${p}`, 64) }}
                    />
                    <span className={on ? "text-ink" : "text-ink-muted group-hover:text-ink"}>{PATTERN_LABELS[p]}</span>
                  </button>
                );
              })}
            </div>
            {coverUp.field}
            {coverUp.error && <p className="text-sm text-danger">{coverUp.error}</p>}
            {value.coverUrl ? (
              <div className="space-y-2.5 rounded-2xl border border-line bg-paper p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">Photo mood</p>
                  <div className="flex gap-1">
                    <PillButton tone="quiet" onClick={coverUp.open} disabled={coverUp.busy}>Change photo</PillButton>
                    <PillButton tone="quiet" onClick={() => { setLastCover(null); patch({ coverUrl: null }); }}>Remove</PillButton>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Photo mood">
                  {PHOTO_MOODS.map((m) => {
                    const on = value.photoMood === m;
                    return (
                      <button key={m} type="button" role="radio" aria-checked={on} onClick={() => set("photoMood", m)} className={`rounded-xl border px-3 py-2 text-left transition-colors ${on ? "border-accent bg-accent-soft" : "border-line bg-cream/60 hover:border-ink-muted"}`}>
                        <span className={`block text-sm font-semibold ${on ? "text-accent" : "text-ink"}`}>{PHOTO_MOOD_LABELS[m].name}</span>
                        <span className="block text-[11px] leading-snug text-ink-muted">{PHOTO_MOOD_LABELS[m].hint}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-ink-muted">Tip: the Bold stamp style puts stamps right on the photo.</p>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">Your storefront, a latte, your pastry case: a photo makes the card feel like yours.</p>
            )}
          </Section>

          <Section label="Stamp">
            <div className="grid grid-cols-6 gap-2 @md:grid-cols-9" role="radiogroup" aria-label="Stamp icon">
              <button
                type="button"
                role="radio"
                aria-checked={usingOwnStamp}
                aria-label={lastStamp ? "Your own stamp" : "Upload your own stamp"}
                title={lastStamp ? "Your own stamp" : "Upload your own stamp"}
                onClick={() => (lastStamp && !usingOwnStamp ? patch({ stampImageUrl: lastStamp }) : stampUp.open())}
                disabled={stampUp.busy}
                className={`grid aspect-square place-items-center rounded-xl border transition-colors ${usingOwnStamp ? "border-accent bg-accent-soft" : lastStamp ? "border-line bg-paper hover:border-ink-muted" : "border-dashed border-ink-muted bg-paper text-ink-soft hover:text-ink"}`}
              >
                {stampUp.busy ? <Spinner className="h-5 w-5" /> : lastStamp ? <StampImage src={lastStamp} /> : <span className="text-[10px] font-semibold leading-tight">+<br />Yours</span>}
              </button>
              {value.logoUrl && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={usingLogoStamp}
                  aria-label="Use my logo as the stamp"
                  title="Use my logo as the stamp"
                  onClick={() => patch({ stampImageUrl: value.logoUrl })}
                  className={`grid aspect-square place-items-center rounded-xl border transition-colors ${usingLogoStamp ? "border-accent bg-accent-soft" : "border-line bg-paper hover:border-ink-muted"}`}
                >
                  <StampImage src={value.logoUrl} />
                </button>
              )}
              {STAMP_STYLES.map((s: StampStyle) => {
                const on = !value.stampImageUrl && value.stampStyle === s;
                return (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={STAMP_STYLE_LABELS[s]}
                    title={STAMP_STYLE_LABELS[s]}
                    onClick={() => patch({ stampStyle: s, stampImageUrl: null })}
                    className={`grid aspect-square place-items-center rounded-xl border transition-colors ${on ? "border-accent bg-accent-soft" : "border-line bg-paper hover:border-ink-muted"}`}
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: ink, color: readableOn(ink) }}>
                      <StampIcon style={s} className="h-[18px] w-[18px]" />
                    </span>
                  </button>
                );
              })}
            </div>
            {stampUp.field}
            {stampUp.error && <p className="text-sm text-danger">{stampUp.error}</p>}
            {usingOwnStamp
              ? <p className="text-sm text-ink-muted">Your image goes in every stamp. <button type="button" onClick={stampUp.open} className="font-medium text-ink underline">Change it</button></p>
              : usingLogoStamp ? <p className="text-sm text-ink-muted">Your logo goes in every stamp.</p>
              : <p className="text-sm text-ink-muted">Pick an icon, or tap <span className="font-medium text-ink">+ Yours</span> to stamp with your own image{value.logoUrl ? " or your logo" : ""}.</p>}
          </Section>

          <Section label="Stamp style">
            <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Stamp style">
              {STAMP_LOOKS.map((sl) => {
                const on = value.stampLook === sl;
                return (
                  <button
                    key={sl}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set("stampLook", sl)}
                    className={`rounded-2xl border p-1.5 pb-2 text-left transition-colors ${on ? "border-accent bg-accent-soft" : "border-line bg-paper hover:border-ink-muted"}`}
                  >
                    <span className="block overflow-hidden rounded-xl [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: looksArt[sl] }} />
                    <span className={`mt-1.5 block px-1 text-xs font-semibold ${on ? "text-accent" : "text-ink"}`}>{STAMP_LOOK_LABELS[sl].name}</span>
                    <span className="block px-1 text-[11px] leading-snug text-ink-muted">{STAMP_LOOK_LABELS[sl].hint}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section label="Stamp colour">
            <div className="flex flex-wrap items-center gap-2.5" role="radiogroup" aria-label="Stamp colour">
              <button
                type="button"
                role="radio"
                aria-checked={!value.stampColor}
                onClick={() => set("stampColor", null)}
                className={`h-9 rounded-full border px-3.5 text-sm font-medium ${!value.stampColor ? "border-accent bg-accent text-accent-ink" : "border-line bg-paper text-ink-soft hover:border-ink-muted"}`}
              >
                Auto
              </button>
              {INKS.map((i) => {
                const on = value.stampColor?.toLowerCase() === i.hex;
                return (
                  <button
                    key={i.hex}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={i.name}
                    title={i.name}
                    onClick={() => set("stampColor", i.hex)}
                    className={`h-9 w-9 rounded-full border border-black/10 transition-transform hover:scale-110 ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : ""}`}
                    style={{ background: i.hex }}
                  />
                );
              })}
              <ColourWell value={value.stampColor ?? ink} on={customInk} onChange={(hex) => set("stampColor", hex)} label="Your own stamp colour" />
            </div>
            {faintInk && <p className="text-sm text-brick">Those stamps will be hard to see. Pick a stronger colour or try Auto.</p>}
          </Section>
        </div>

        <div className="space-y-7">
          <p className="font-heading text-lg text-ink">The reward</p>
          <Section label="Stamps to earn it" error={errors.stampsRequired}>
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

          <Section label="What they get" htmlFor={`${id}-reward`} error={errors.rewardText}>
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
      </div>

      <div className="order-1 @3xl:order-2">
        <div className="@3xl:sticky @3xl:top-8">
          <CardPreview design={value} stamps={shown} milestones={milestones} justStamped={landed} className="mx-auto max-w-[380px]" />
          <div className="mx-auto mt-4 flex max-w-[380px] items-center justify-between gap-3 text-sm">
            <p className="text-ink-muted">{shown >= value.stampsRequired ? "Reward earned." : "How it looks in Apple and Google Wallet"}</p>
            <button type="button" onClick={tryStamp} className="flex-none rounded-full border border-line bg-paper px-4 py-2 font-medium text-ink hover:border-ink-muted">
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
          <input type="hidden" name="pattern" value={value.pattern} />
          <input type="hidden" name="stampLook" value={value.stampLook} />
          <input type="hidden" name="stampColor" value={value.stampColor ?? ""} />
          <input type="hidden" name="logoUrl" value={value.logoUrl ?? ""} />
          <input type="hidden" name="coverUrl" value={value.coverUrl ?? ""} />
          <input type="hidden" name="photoMood" value={value.photoMood} />
          <input type="hidden" name="stampImageUrl" value={value.stampImageUrl ?? ""} />
          <input type="hidden" name="stampsRequired" value={value.stampsRequired} />
          <input type="hidden" name="rewardText" value={value.rewardText} />
          <input type="hidden" name="welcomeStamps" value={value.welcomeStamps} />
        </>
      )}
    </div>
    </div>
  );
}

function StampImage({ src }: { src: string }) {
  return (
    <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-white ring-1 ring-line">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-[82%] w-[82%] object-contain" />
    </span>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

function ColourWell({ value, on, onChange, label }: { value: string; on: boolean; onChange: (hex: string) => void; label: string }) {
  return (
    <label
      className={`relative grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-dashed border-ink-muted text-ink-soft transition-transform hover:scale-110 ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : ""}`}
      style={on ? { background: value, borderStyle: "solid", color: readableOn(value) } : undefined}
      title={label}
    >
      <span aria-hidden className="text-lg leading-none">+</span>
      <span className="sr-only">{label}</span>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
    </label>
  );
}

function Section({ label, htmlFor, error, aside, children }: { label: string; htmlFor?: string; error?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        {htmlFor ? <label htmlFor={htmlFor} className="block text-sm font-semibold text-ink">{label}</label> : <p className="text-sm font-semibold text-ink">{label}</p>}
        {aside}
      </div>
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
