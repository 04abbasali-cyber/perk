"use client";

import Link from "next/link";
import { useRef } from "react";
import { WalletCard, MAPLE, type CardTheme } from "./wallet-card";

/** Example cafés, each with its own colours. Each one opens the designer pre-filled (/start?style=key). */
const STYLES: { key: string; theme: CardTheme; stamps: number; member: string }[] = [
  { key: "maple", theme: MAPLE, stamps: 6, member: "Maya" },
  { key: "moss", theme: { name: "Moss Matcha", initials: "MM", reward: "A free matcha latte", bg: "#3f5a2f", bg2: "#2c4021", text: "#eef3e2", ink: "#c9dca6" }, stamps: 3, member: "Jordan" },
  { key: "petit", theme: { name: "Petit Four", initials: "P4", reward: "A pastry of your choice", bg: "#a84b5c", bg2: "#8a3646", text: "#fff3ef", ink: "#ffd9d2" }, stamps: 8, member: "Ahmed" },
  { key: "night", theme: { name: "Night Owl Roasters", initials: "NO", reward: "Any filter coffee", bg: "#1d1e22", bg2: "#0f1012", text: "#f1ede4", ink: "#e9b949" }, stamps: 4, member: "Priya" },
  { key: "harbour", theme: { name: "Harbour Tea Co.", initials: "HT", reward: "A free pot of tea", bg: "#24506b", bg2: "#173a50", text: "#eaf3f8", ink: "#a8d3e8" }, stamps: 9, member: "Luc" },
  { key: "sunny", theme: { name: "Sunny Side", initials: "SS", reward: "A free fresh juice", bg: "#b9561a", bg2: "#9a430f", text: "#fff8ec", ink: "#ffe2a8" }, stamps: 2, member: "Sam" },
];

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
            <Link href={`/start?style=${s.key}`} className="pl-styles-link" aria-label={`Start from the ${s.theme.name} style`}>
              <WalletCard stamps={s.stamps} member={s.member} theme={s.theme} />
              <figcaption>
                <span>{s.theme.name}</span>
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
