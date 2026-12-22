import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { mutedOn } from "@/lib/color";
import { renderCardArtPng } from "@/lib/wallet/strip-image";
import { exampleCafe } from "./wallet-card";

export const alt = "Punchline: every tenth coffee is the punchline. A café stamp card in Apple and Google Wallet.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (f: string) => readFile(join(process.cwd(), "assets/fonts", f));

const GREEN = "#1F4D3A";
const PAPER = "#F7F2E9";
const BRICK = "#B5452C";
const INK = "#18291f";

/** The tally mark, drawn as plain SVG (satori supports inline SVG, not masks, so the knockout is a paper-coloured stroke). */
function Mark({ size: w, color, bg }: { size: number; color: string; bg: string }) {
  const bars = [14, 23, 32, 41];
  return (
    <svg width={w} height={(w * 44) / 56} viewBox="0 0 56 44">
      {bars.map((x) => <line key={x} x1={x} y1={5} x2={x} y2={39} stroke={color} strokeWidth={6.5} strokeLinecap="round" />)}
      <line x1={4} y1={33} x2={52} y2={13} stroke={bg} strokeWidth={13} strokeLinecap="round" />
      <line x1={4} y1={33} x2={52} y2={13} stroke={color} strokeWidth={6.5} strokeLinecap="round" />
    </svg>
  );
}

function Cup({ color }: { color: string }) {
  return (
    <svg width={30} height={30} viewBox="0 0 24 24">
      <path d="M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8z" fill={color} />
      <path d="M16 9.5h1.5a2.5 2.5 0 0 1 0 5H16" stroke={color} strokeWidth={1.8} fill="none" />
    </svg>
  );
}

export default async function Image() {
  const [serif, serifItalic, sans] = await Promise.all([
    font("fraunces-latin-500-normal.woff"),
    font("fraunces-latin-500-italic.woff"),
    font("instrument-sans-latin-500-normal.woff"),
  ]);
  const stamps = 7;
  const design = exampleCafe("maple");
  const art = `data:image/png;base64,${(await renderCardArtPng({ ...design, rewardTiers: [] }, stamps, { scale: 3 })).toString("base64")}`;
  const label = { fontSize: 14, letterSpacing: 1.4, color: mutedOn(design.brandColor) };
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, color: INK, fontFamily: "Instrument Sans", padding: "64px 64px 64px 72px" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 610 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, color: GREEN }}>
            <Mark size={52} color={GREEN} bg={PAPER} />
            <span style={{ fontFamily: "Fraunces", fontSize: 38, letterSpacing: -0.5 }}>Punchline</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Fraunces", fontSize: 69, lineHeight: 1.04, letterSpacing: -2, whiteSpace: "nowrap", color: GREEN }}>
            <span>Every tenth coffee</span>
            <span style={{ display: "flex" }}>
              is the&nbsp;
              <span style={{ display: "flex", position: "relative", fontStyle: "italic" }}>
                punchline.
                <span style={{ position: "absolute", left: 2, right: 18, top: 75, height: 7, borderRadius: 99, background: BRICK, transform: "rotate(-3deg)" }} />
              </span>
            </span>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#4a5a51" }}>Stamp cards in Apple &amp; Google Wallet, for independent cafés.</div>
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 440, borderRadius: 24, overflow: "hidden", background: design.brandColor, color: "#fff", transform: "rotate(4deg)", boxShadow: "0 30px 60px rgba(24,41,31,0.25)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "20px 24px 14px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 54, height: 54, borderRadius: 99, background: "#fdfbf6" }}><Cup color={design.brandColor} /></div>
              <span style={{ display: "flex", flex: 1, fontSize: 27 }}>{design.name}</span>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}><span style={label}>STAMPS</span><span style={{ fontSize: 28 }}>{stamps}/10</span></div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={art} width={440} height={169} alt="" />
            <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 24px 26px", fontSize: 23 }}>
              <div style={{ display: "flex", flexDirection: "column" }}><span style={label}>REWARD</span><span>{design.rewardText}</span></div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}><span style={label}>TO GO</span><span>{10 - stamps} stamps</span></div>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Fraunces", data: serif, style: "normal", weight: 500 },
        { name: "Fraunces", data: serifItalic, style: "italic", weight: 500 },
        { name: "Instrument Sans", data: sans, style: "normal", weight: 500 },
      ],
    },
  );
}
