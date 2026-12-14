import type { StampStyle } from "@/lib/db/schema";

/**
 * Icon drawn inside a filled stamp, in a 24×24 box. Shared by the web grid, the card art and the
 * wallet strip, so every surface draws the same mark. Single colour on purpose: holes are cut with
 * `evenodd` rather than drawn in a second colour, so an icon reads on any ink.
 */
export type IconPath = { d: string; kind: "fill" | "stroke"; evenodd?: boolean; t?: string };

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

export const STAMP_ICONS: Record<StampStyle, IconPath[]> = {
  check: [{ d: "M6 12.5l3.5 3.5L18 8", kind: "stroke" }],
  star: [{ d: "M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.4L12 17.4l-5.7 3 1.1-6.4L2.8 9.5l6.4-.9z", kind: "fill" }],
  heart: [{ d: "M12 20.6S3.6 15.6 3.6 9.6C3.6 6.9 5.7 5 8.1 5c1.7 0 3.1.9 3.9 2.3C12.8 5.9 14.2 5 15.9 5c2.4 0 4.5 1.9 4.5 4.6 0 6-8.4 11-8.4 11z", kind: "fill" }],
  cup: [
    { d: "M4.5 7h12v5.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V7z", kind: "fill" },
    { d: "M16.5 9h1.3a2.6 2.6 0 0 1 0 5.2h-1.3M6 20.5h9", kind: "stroke" },
  ],
  bean: [
    { d: "M11.4 3.1C7.9 3.6 5.5 7.4 5.5 12s2.4 8.4 5.9 8.9c-1.9-2.4-1.9-5-.3-7.6 1.6-2.7 1.7-6.1.3-10.2z", kind: "fill", t: "rotate(32 12 12)" },
    { d: "M12.6 20.9c3.5-.5 5.9-4.3 5.9-8.9s-2.4-8.4-5.9-8.9c1.9 2.4 1.9 5 .3 7.6-1.6 2.7-1.7 6.1-.3 10.2z", kind: "fill", t: "rotate(32 12 12)" },
  ],
  croissant: [
    { d: "M2.5 17.6C3.8 10.6 7.6 6.4 12 6.4s8.2 4.2 9.5 11.2c-2.7-2-5.9-3.1-9.5-3.1s-6.8 1.1-9.5 3.1zM7.9 8.6l1.3-.8 1.2 6.9-1.4.3zM16.1 8.6l-1.3-.8-1.2 6.9 1.4.3z", kind: "fill", evenodd: true },
  ],
  donut: [{ d: `${circle(12, 12, 9)}${circle(12, 12, 3.2)}`, kind: "fill", evenodd: true }],
  cookie: [{ d: `${circle(12, 12, 9)}${circle(8.6, 9, 1.5)}${circle(14.6, 8.2, 1.2)}${circle(15.2, 14.6, 1.6)}${circle(9.6, 15.4, 1.2)}${circle(12, 11.8, 0.9)}`, kind: "fill", evenodd: true }],
  cake: [
    { d: "M3.5 19.5V14.8L19.2 8.4l1.3.5v10.6zM3.5 15.9h17v1.3h-17z", kind: "fill", evenodd: true },
    { d: circle(17.6, 5.4, 1.9), kind: "fill" },
  ],
  icecream: [
    { d: "M6.6 10a5.4 5.4 0 0 1 10.8 0z", kind: "fill" },
    { d: "M7.2 11.6h9.6L12 21.6z", kind: "fill" },
  ],
  leaf: [
    { d: "M5.5 18.5C5 10.5 10 4.5 20 4c.4 9.8-5.6 14.9-14.5 14.5z", kind: "fill" },
    { d: "M3.5 20.5l7-7", kind: "stroke" },
  ],
  sparkle: [
    { d: "M11 2.5c.8 4.9 2.6 6.7 7.5 7.5-4.9.8-6.7 2.6-7.5 7.5-.8-4.9-2.6-6.7-7.5-7.5 4.9-.8 6.7-2.6 7.5-7.5z", kind: "fill" },
    { d: "M18.6 15.2c.35 2 1.1 2.75 3.1 3.1-2 .35-2.75 1.1-3.1 3.1-.35-2-1.1-2.75-3.1-3.1 2-.35 2.75-1.1 3.1-3.1z", kind: "fill" },
  ],
  flower: [
    { d: `${circle(12, 6.6, 3.4)}${circle(17.1, 10.3, 3.4)}${circle(15.2, 16.4, 3.4)}${circle(8.8, 16.4, 3.4)}${circle(6.9, 10.3, 3.4)}`, kind: "fill" },
    { d: `${circle(12, 12, 4.9)}${circle(12, 12, 2)}`, kind: "fill", evenodd: true },
  ],
  sun: [
    { d: circle(12, 12, 4.4), kind: "fill" },
    { d: "M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6", kind: "stroke" },
  ],
  moon: [{ d: "M19.8 14.6A8.3 8.3 0 1 1 9.4 4.2a6.8 6.8 0 0 0 10.4 10.4z", kind: "fill" }],
  paw: [
    { d: `${circle(5.8, 10.6, 2)}${circle(9.4, 6.4, 2.1)}${circle(14.6, 6.4, 2.1)}${circle(18.2, 10.6, 2)}`, kind: "fill" },
    { d: "M12 11.6c-3 0-6 3.6-6 6.2 0 1.6 1.3 2.4 2.7 2.4 1.4 0 2.2-.7 3.3-.7s1.9.7 3.3.7c1.4 0 2.7-.8 2.7-2.4 0-2.6-3-6.2-6-6.2z", kind: "fill" },
  ],
  smile: [{ d: `${circle(12, 12, 9.2)}${circle(8.9, 9.6, 1.3)}${circle(15.1, 9.6, 1.3)}M7.6 13.4h8.8a4.4 4.4 0 0 1-8.8 0z`, kind: "fill", evenodd: true }],
};

export const STAMP_STYLE_LABELS: Record<StampStyle, string> = {
  check: "Tick",
  star: "Star",
  heart: "Heart",
  cup: "Coffee",
  bean: "Bean",
  croissant: "Croissant",
  donut: "Doughnut",
  cookie: "Cookie",
  cake: "Cake",
  icecream: "Ice cream",
  leaf: "Leaf",
  sparkle: "Sparkle",
  flower: "Flower",
  sun: "Sun",
  moon: "Moon",
  paw: "Paw",
  smile: "Smile",
};

/** One icon as SVG markup in the 24-unit box, in a single colour. Used by the card art and the wallet strip. */
export function iconSvg(style: StampStyle, color: string): string {
  return (STAMP_ICONS[style] ?? STAMP_ICONS.check)
    .map((p) => {
      const t = p.t ? ` transform="${p.t}"` : "";
      return p.kind === "fill"
        ? `<path d="${p.d}" fill="${color}"${p.evenodd ? ' fill-rule="evenodd"' : ""}${t}/>`
        : `<path d="${p.d}" stroke="${color}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"${t}/>`;
    })
    .join("");
}
