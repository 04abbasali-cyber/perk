import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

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
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: PAPER, color: INK, fontFamily: "Instrument Sans", padding: "64px 72px" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 640 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, color: GREEN }}>
            <Mark size={52} color={GREEN} bg={PAPER} />
            <span style={{ fontFamily: "Fraunces", fontSize: 38, letterSpacing: -0.5 }}>Punchline</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontFamily: "Fraunces", fontSize: 76, lineHeight: 1.02, letterSpacing: -2, color: GREEN }}>
            <span>Every tenth coffee</span>
            <span style={{ display: "flex" }}>
              is the&nbsp;
              <span style={{ display: "flex", position: "relative", fontStyle: "italic" }}>
                punchline.
                <span style={{ position: "absolute", left: 2, right: 18, top: 82, height: 7, borderRadius: 99, background: BRICK, transform: "rotate(-3deg)" }} />
              </span>
            </span>
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#4a5a51" }}>Stamp cards in Apple &amp; Google Wallet, for independent cafés.</div>
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 400, height: 400, borderRadius: 28, background: "#3e2a20", color: "#f4e9d6", padding: 30, transform: "rotate(4deg)", boxShadow: "0 30px 60px rgba(24,41,31,0.25)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 54, height: 54, borderRadius: 14, background: "#e6c393", color: "#3e2a20", fontFamily: "Fraunces", fontSize: 20 }}>M&amp;B</div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontFamily: "Fraunces", fontSize: 28 }}>Maple &amp; Bean</span>
                <span style={{ fontSize: 16, opacity: 0.7 }}>{stamps} of 10 stamps</span>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 34 }}>
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: 99, border: i < stamps ? "none" : "2px dashed rgba(244,233,214,0.45)", background: i < stamps ? "#e6c393" : "transparent", fontSize: 12 }}>
                  {i < stamps ? <Cup color="#3e2a20" /> : i === 9 ? "Free" : ""}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "auto", fontSize: 16 }}>
              <div style={{ display: "flex", flexDirection: "column" }}><span style={{ opacity: 0.6, fontSize: 13, letterSpacing: 1.5 }}>REWARD</span><span>Any drink, on us</span></div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}><span style={{ opacity: 0.6, fontSize: 13, letterSpacing: 1.5 }}>MEMBER</span><span>Maya</span></div>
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
