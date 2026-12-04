import { ImageResponse } from "next/og";
import { C, Masthead, Rule, ogFonts } from "@/lib/og";
import { HunchMark } from "@/lib/og-mark";
import { Phi } from "@/lib/pm-math";

export const alt = "Hunch: every take is a market. Prediction markets as Solana Blinks, priced by the pm-AMM.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Site-wide link preview: the masthead, the promise, and the curve behind it. */
export default async function OpenGraphImage() {
  const cw = 380;
  const ch = 270;
  const d = Array.from({ length: 81 }, (_, i) => {
    const z = -3.2 + (6.4 * i) / 80;
    return `${i ? "L" : "M"}${((i / 80) * cw).toFixed(1)} ${(ch - Phi(z) * ch).toFixed(1)}`;
  }).join(" ");
  const dot = 0.63;
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", background: C.paper, padding: 64, fontFamily: "Sans", color: C.ink }}>
        <Masthead size={22} right={<HunchMark size={44} />} />
        <div style={{ display: "flex", marginTop: 14 }}>
          <Rule double />
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between", gap: 40 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", flexDirection: "column", fontFamily: "Serif", fontSize: 88, lineHeight: 0.98, letterSpacing: -2 }}>
              <span>Every take</span>
              <span>is a market.</span>
              <span style={{ fontStyle: "italic", color: C.yes }}>Trade it from the post.</span>
            </div>
            <div style={{ display: "flex", gap: 12, marginTop: 34 }}>
              {[
                ["YES · $5", C.yes],
                ["NO · $25", C.no],
              ].map(([t, c]) => (
                <span key={t} style={{ display: "flex", padding: "12px 26px", borderRadius: 999, background: c, color: C.paper, fontWeight: 600, fontSize: 26 }}>
                  {t}
                </span>
              ))}
            </div>
          </div>
          <svg width={cw + 20} height={ch + 20} viewBox={`-10 -10 ${cw + 20} ${ch + 20}`} style={{ flexShrink: 0 }}>
            <line x1="0" y1={ch / 2} x2={cw} y2={ch / 2} stroke={C.rule} strokeWidth="2" strokeDasharray="4 6" />
            <path d={d} fill="none" stroke={C.ink} strokeWidth="5" strokeLinecap="round" />
            <circle cx={cw * dot} cy={ch - Phi(-3.2 + 6.4 * dot) * ch} r="14" fill={C.yes} stroke={C.paper} strokeWidth="4" />
          </svg>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 16, borderTop: `1px solid ${C.rule}`, fontFamily: "Mono", fontSize: 20, color: C.ink3 }}>
          <span>Solana Blinks · Paradigm pm-AMM</span>
          <span>devnet</span>
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts() },
  );
}
