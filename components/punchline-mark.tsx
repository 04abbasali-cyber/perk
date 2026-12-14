import { useId } from "react";

/**
 * The Punchline tally mark: four strokes and the slash that completes the count.
 * Single colour (currentColor), knockout gap around the slash so it reads at 16px.
 * `parts` adds data attributes so the landing page can animate each stroke.
 */
export function PunchlineMark({ className = "", parts = false, title }: { className?: string; parts?: boolean; title?: string }) {
  const id = useId().replace(/:/g, "");
  const bars = [14, 23, 32, 41];
  return (
    <svg viewBox="0 0 56 44" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <mask id={`pm-${id}`} maskUnits="userSpaceOnUse">
          <rect width="56" height="44" fill="#fff" />
          <line x1="4" y1="33" x2="52" y2="13" stroke="#000" strokeWidth="13" strokeLinecap="round" />
        </mask>
      </defs>
      <g mask={`url(#pm-${id})`} stroke="currentColor" strokeWidth="6.5" strokeLinecap="round">
        {bars.map((x) => (
          <line key={x} x1={x} y1="5" x2={x} y2="39" data-bar={parts ? "" : undefined} pathLength={parts ? 1 : undefined} />
        ))}
      </g>
      <line x1="4" y1="33" x2="52" y2="13" stroke="currentColor" strokeWidth="6.5" strokeLinecap="round" data-slash={parts ? "" : undefined} pathLength={parts ? 1 : undefined} />
    </svg>
  );
}
