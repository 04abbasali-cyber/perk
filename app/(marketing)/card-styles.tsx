"use client";

import Link from "next/link";
import { useRef } from "react";
import { PRESETS } from "@/lib/card-design";
import { exampleCafe, WalletCard } from "./wallet-card";

/** Example cafés, each with its own look. Each one opens the designer pre-filled (/start?style=key). */
const STYLES = Object.entries(PRESETS).map(([key, p]) => ({ key, design: exampleCafe(key), stamps: p.demoStamps }));

export function CardStyles() {
  const track = useRef<HTMLDivElement>(null);
  const nudge = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>(".pl-styles-item");
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 220) + 16) * 2, behavior: "smooth" });
  };
  return (
    <div className="pl-styles" data-styles>
      <div className="pl-styles-head">
        <p className="pl-styles-title">Your card, in your colours</p>
        <div className="pl-styles-nav">
          <Link href="/start" className="pl-styles-cta">Design your own <span aria-hidden>→</span></Link>
          <button type="button" onClick={() => nudge(-1)} aria-label="Previous card styles">
            <svg viewBox="0 0 20 20" aria-hidden><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
          </button>
          <button type="button" onClick={() => nudge(1)} aria-label="Next card styles">
            <svg viewBox="0 0 20 20" aria-hidden><path d="M7.5 4.5 13 10l-5.5 5.5" /></svg>
          </button>
        </div>
      </div>
      <div className="pl-styles-track" ref={track} aria-label="Example stamp card styles" role="region">
        {STYLES.map((s) => (
          <figure key={s.key} className="pl-styles-item">
            <Link href={`/start?style=${s.key}`} className="pl-styles-link" aria-label={`Start from the ${s.design.name} style`}>
              <WalletCard stamps={s.stamps} design={s.design} />
              <figcaption>
                <span>{s.design.name}</span>
                <span className="pl-styles-use" aria-hidden>Use this →</span>
              </figcaption>
            </Link>
          </figure>
        ))}
        <figure className="pl-styles-item">
          <Link href="/start" className="pl-styles-own">
            <span className="pl-styles-own-plus" aria-hidden>+</span>
            <strong>Make your own</strong>
            <span>Your colour, your stamp, your reward. About a minute.</span>
          </Link>
        </figure>
      </div>
    </div>
  );
}
