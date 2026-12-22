import type { CSSProperties } from "react";
import { CafeMark } from "@/components/stamp-card";
import { StampIcon } from "@/components/stamp-grid";
import { renderCardArtLayers, STRIP_H, STRIP_W } from "@/lib/card-art";
import { PRESETS, presetDesign, type CardDesign } from "@/lib/card-design";
import { mutedOn, readableOn } from "@/lib/color";
import { stampsLabel } from "@/lib/domain/tiers";

/**
 * An example café's pass, laid out and drawn like the real thing (same art as the wallet passes), but sized
 * by its container and with every stamp its own element, so the landing page can stamp it live.
 */

/** One of the example cafés, ready to draw. */
export function exampleCafe(key: string): CardDesign {
  return { ...presetDesign(key)!, name: PRESETS[key].name };
}

export const MAPLE = exampleCafe("maple");

export function WalletCard({ stamps, id, flip = false, design = MAPLE, fresh }: { stamps: number; id?: string; flip?: boolean; design?: CardDesign; /** A stamp that just landed, for CSS to animate. */ fresh?: number }) {
  const total = design.stampsRequired;
  const art = { ...design, total, idPrefix: `wc-${id ?? design.stampStyle}-${design.brandColor.slice(1)}` };
  const empty = renderCardArtLayers({ ...art, stamps: 0 });
  const full = renderCardArtLayers({ ...art, stamps: total });
  const vars = { "--mb": design.brandColor, "--mb-cream": readableOn(design.brandColor), "--pl-label": mutedOn(design.brandColor) } as CSSProperties;
  return (
    <div className="pl-card" style={vars} data-card={id} aria-label={`Example ${design.name} stamp card with ${stamps} of ${total} stamps`} role="img">
      <div className="pl-card-inner" data-card-inner>
        <div className="pl-card-face pl-card-front">
          <div className="pl-card-top">
            <CafeMark shop={design} className="pl-card-mark" />
            <span className="pl-card-name">{design.name}</span>
            <span className="pl-card-count">
              <small>Stamps</small>
              <b><span data-count>{stamps}</span>/{total}</b>
            </span>
          </div>
          <svg className="pl-strip" viewBox={`0 0 ${STRIP_W} ${STRIP_H}`} aria-hidden>
            <g dangerouslySetInnerHTML={{ __html: empty.base + empty.cells.join("") }} />
            {full.cells.map((cell, i) => (
              <g key={i} className="pl-ink" data-stamp={i} data-on={i < stamps ? "" : undefined} data-fresh={i === fresh ? "" : undefined} dangerouslySetInnerHTML={{ __html: cell }} />
            ))}
          </svg>
          <div className="pl-card-fields">
            <div><small>Reward</small><b>{design.rewardText}</b></div>
            <div><small>To go</small><b data-togo>{stampsLabel(total - stamps)}</b></div>
          </div>
          <div className="pl-card-qr">
            <FakeQr seed={7} />
          </div>
        </div>
        {flip ? (
          <div className="pl-card-face pl-card-back" aria-hidden>
            <CafeMark shop={design} className="pl-card-mark" />
            <p className="pl-back-kicker">{total} of {total}</p>
            <p className="pl-back-title">Free drink ready.</p>
            <p className="pl-back-body">Show this card at the counter. Your next card starts right after.</p>
            <span className="pl-back-seal"><CupGlyph /></span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** Maple & Bean's mark wherever its logo shows up on the page. */
export function CupGlyph() {
  return <StampIcon style="cup" />;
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
