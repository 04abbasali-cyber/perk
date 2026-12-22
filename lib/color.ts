/** Lighten (amount > 0) or darken (amount < 0) a #rrggbb colour by a fraction of the distance to white/black. */
export function shadeHex(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return hex;
  const ch = (h: string) => {
    const v = parseInt(h, 16);
    const target = amount < 0 ? 0 : 255;
    const out = Math.round(v + (target - v) * Math.min(1, Math.abs(amount)));
    return out.toString(16).padStart(2, "0");
  };
  return `#${ch(m[1])}${ch(m[2])}${ch(m[3])}`;
}

/** Brand gradient for the hero card: brand colour fading to a slightly darker shade. */
export function brandGradient(hex: string): string {
  return `linear-gradient(180deg, ${hex} 0%, ${shadeHex(hex, -0.18)} 100%)`;
}

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return 0;
  const lin = (h: string) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
}

/** WCAG contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour for a card in this brand colour: white unless the colour is light. */
export function readableOn(hex: string): "#ffffff" | "#1b1b1b" {
  return contrastRatio(hex, "#ffffff") >= contrastRatio(hex, "#1b1b1b") ? "#ffffff" : "#1b1b1b";
}

/** Blend two #rrggbb colours: 0 is all `a`, 1 is all `b`. */
export function mixHex(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.replace("#", "").slice(i, i + 2), 16);
  return `#${[0, 2, 4].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** Small-label colour on a card: softer than the values next to it, but never under 4.5:1. */
export function mutedOn(hex: string): string {
  const fg = readableOn(hex);
  for (const t of [0.32, 0.24, 0.16, 0.08]) {
    const c = mixHex(fg, hex, t);
    if (contrastRatio(c, hex) >= 4.5) return c;
  }
  return fg;
}
