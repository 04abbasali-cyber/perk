import type { CSSProperties } from "react";

/**
 * A Maple & Bean wallet pass, drawn in HTML so the landing page can stamp it live.
 * The café's colours, not ours: Punchline only signs the bottom edge, as on a real pass.
 */

const STAMP_TILT = [-8, 5, -3, 9, -6, 4, -10, 7, -4, 0];

export type CardTheme = { name: string; initials: string; reward: string; bg: string; bg2: string; text: string; ink: string };

export const MAPLE: CardTheme = { name: "Maple & Bean", initials: "M&B", reward: "Any drink, on us", bg: "#3e2a20", bg2: "#2f1f17", text: "#f4e9d6", ink: "#e6c393" };

export function WalletCard({ stamps, member = "Maya", id, flip = false, theme = MAPLE, fresh }: { stamps: number; member?: string; id?: string; flip?: boolean; theme?: CardTheme; /** A stamp that just landed, for CSS to animate. */ fresh?: number }) {
  const vars = { "--mb": theme.bg, "--mb-2": theme.bg2, "--mb-cream": theme.text, "--mb-latte": theme.ink } as CSSProperties;
  return (
    <div className="pl-card" style={vars} data-card={id} aria-label={`Example ${theme.name} stamp card with ${stamps} of 10 stamps`} role="img">
      <div className="pl-card-inner" data-card-inner>
        <div className="pl-card-face pl-card-front">
          <div className="pl-card-top">
            <span className="pl-card-logo" aria-hidden>{theme.initials}</span>
            <span className="pl-card-name">{theme.name}</span>
            <span className="pl-card-count">
              <small>Stamps</small>
              <b><span data-count>{stamps}</span>/10</b>
            </span>
          </div>
          <ol className="pl-stamps" aria-hidden>
            {STAMP_TILT.map((tilt, i) => (
              <li key={i} className={i === 9 ? "pl-slot pl-slot--reward" : "pl-slot"}>
                {i === 9 ? <span className="pl-slot-free">Free</span> : null}
                <span className="pl-ink" data-stamp={i} data-on={i < stamps ? "" : undefined} data-fresh={i === fresh ? "" : undefined} style={{ rotate: `${tilt}deg` }}>
                  <CupGlyph />
                </span>
              </li>
            ))}
          </ol>
          <div className="pl-card-fields">
            <div><small>Reward</small><b>{theme.reward}</b></div>
            <div><small>Member</small><b>{member}</b></div>
          </div>
          <div className="pl-card-qr">
            <FakeQr seed={7} />
          </div>
          <p className="pl-card-issuer">Issued by Punchline</p>
        </div>
        {flip ? (
          <div className="pl-card-face pl-card-back" aria-hidden>
            <span className="pl-card-logo">{theme.initials}</span>
            <p className="pl-back-kicker">10 of 10</p>
            <p className="pl-back-title">Free drink ready.</p>
            <p className="pl-back-body">Show this card at the counter. Your next card starts right after.</p>
            <span className="pl-back-seal"><CupGlyph /></span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CupGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M5 9h11v4.5a5.5 5.5 0 0 1-11 0z" fill="currentColor" />
      <path d="M16 10.5h1.6a2.4 2.4 0 0 1 0 4.8H16" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3.5c-.8 1 .8 1.8 0 3M11.5 3.5c-.8 1 .8 1.8 0 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Looks like a QR code, deliberately is not one (deterministic noise + finder squares). */
export function FakeQr({ seed = 1, size = 21 }: { seed?: number; size?: number }) {
  let s = seed * 9301 + 49297;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const finder = (x: number, y: number) => {
    const inBox = (ox: number, oy: number) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
    for (const [ox, oy] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
      if (inBox(ox, oy)) {
        const dx = x - ox, dy = y - oy;
        const ring = dx === 0 || dy === 0 || dx === 6 || dy === 6;
        const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        return ring || core ? 1 : 0;
      }
    }
    return -1;
  };
  let d = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const f = finder(x, y);
      const on = f === -1 ? rand() > 0.52 : f === 1;
      if (on) d += `M${x} ${y}h1v1h-1z`;
    }
  }
  return (
    <svg viewBox={`-1 -1 ${size + 2} ${size + 2}`} aria-hidden shapeRendering="crispEdges">
      <rect x="-1" y="-1" width={size + 2} height={size + 2} fill="#fff" />
      <path d={d} fill="#14110f" />
    </svg>
  );
}
