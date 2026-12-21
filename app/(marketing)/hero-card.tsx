"use client";

import { useState } from "react";
import { WalletCard } from "./wallet-card";

const BONUS = 2;
const TOTAL = 10;

/**
 * The hero's Maple & Bean card, and a button that plays barista. The intro animation lands the two bonus
 * stamps; every press after that lands one more, and the tenth flips the card to the free drink.
 * Nothing leaves the browser.
 */
export function HeroCard() {
  const [stamps, setStamps] = useState(BONUS);
  const [pressed, setPressed] = useState(false);
  const done = stamps >= TOTAL;

  function press() {
    setPressed(true);
    setStamps((s) => (s >= TOTAL ? BONUS : s + 1));
  }

  const left = TOTAL - stamps;
  const status = !pressed ? "" : done ? "Ten stamps. The free drink is ready." : `${stamps} of ${TOTAL}. ${left} to go.`;

  return (
    <>
      <div className="pl-hero-card" data-hero-card data-done={done ? "" : undefined}>
        <WalletCard stamps={stamps} id="hero" flip fresh={pressed && !done ? stamps - 1 : undefined} />
      </div>
      <div className="pl-hero-stamp" data-hero-stamp data-pressed={pressed ? "" : undefined}>
        <button type="button" className="pl-btn pl-hero-stamp-btn" onClick={press}>
          {done ? "Start a new card" : "Add a stamp"}
        </button>
        <p className="pl-hero-stamp-note" aria-hidden>
          {done ? "That’s the punchline." : pressed ? `${left} to the free drink` : "Go on, you’re the barista"}
        </p>
        <p className="pl-sr" role="status" aria-live="polite">{status}</p>
      </div>
    </>
  );
}
