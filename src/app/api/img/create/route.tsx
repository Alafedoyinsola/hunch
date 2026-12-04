import { ImageResponse } from "next/og";
import { C, Masthead, Rule, ogFonts } from "@/lib/og";
import { Phi } from "@/lib/pm-math";

/** Image for the "create a market" Blink: the pm-AMM curve as the hero. */
export async function GET() {
  const W = 800;
  const H = 800;
  const cw = 688;
  const ch = 300;
  const pts: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const z = -3.2 + (6.4 * i) / 80;
    pts.push(`${i === 0 ? "M" : "L"}${((i / 80) * cw).toFixed(1)} ${(ch - Phi(z) * ch).toFixed(1)}`);
  }
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.paper, padding: 56, fontFamily: "Sans", color: C.ink }}>
        <Masthead size={20} />
        <div style={{ display: "flex", marginTop: 14 }}>
          <Rule double />
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Serif", fontSize: 96, lineHeight: 0.98, letterSpacing: -2, marginTop: 44 }}>
          <span>Every take</span>
          <span style={{ fontStyle: "italic", color: C.yes }}>is a market.</span>
        </div>
        <div style={{ flex: 1 }} />
        <svg width={cw} height={ch} viewBox={`0 0 ${cw} ${ch}`}>
          <line x1="0" y1={ch / 2} x2={cw} y2={ch / 2} stroke={C.rule} strokeWidth="2" strokeDasharray="4 6" />
          <line x1={cw / 2} y1="0" x2={cw / 2} y2={ch} stroke={C.rule} strokeWidth="2" strokeDasharray="4 6" />
          <path d={pts.join(" ")} fill="none" stroke={C.ink} strokeWidth="5" strokeLinecap="round" />
          <circle cx={cw * 0.62} cy={ch - Phi(-3.2 + 6.4 * 0.62) * ch} r="13" fill={C.yes} />
        </svg>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 26, paddingTop: 16, borderTop: `1px solid ${C.rule}`, fontFamily: "Mono", fontSize: 19, color: C.ink3 }}>
          <span>P = Φ((y − x) / L√(T − t))</span>
          <span>pm-AMM · devnet</span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await ogFonts(), headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
