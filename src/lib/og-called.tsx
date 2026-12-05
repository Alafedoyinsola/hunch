import { ImageResponse } from "next/og";
import { C, Masthead, Rule, headlineSize, ogFonts } from "./og";
import { shortAddr, usd } from "./market";
import type { CalledIt } from "./server/chain";

/** "Called it" card: a winning buy, with the odds it was bought at. 1200×630. */
export async function calledItImage(c: CalledIt, who: string): Promise<ImageResponse> {
  const W = 1200;
  const H = 630;
  const pad = 60;
  const cents = Math.min(99, Math.max(1, Math.round(c.price * 100)));
  const color = c.side === "yes" ? C.yes : C.no;
  const day = new Date(c.ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const mult = c.price > 0 ? 1 / c.price : 0;
  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.paper, padding: pad, fontFamily: "Sans", color: C.ink }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.ink, color: C.paper, margin: `-${pad}px -${pad}px 26px`, padding: `20px ${pad}px` }}>
          <span style={{ display: "flex", alignItems: "baseline", gap: 16, fontFamily: "Serif", fontSize: 46 }}>
            <span style={{ fontFamily: "Mono", fontSize: 30 }}>{who}</span>
            <span style={{ fontStyle: "italic" }}>called it.</span>
          </span>
          <span style={{ fontFamily: "Sans", fontWeight: 600, fontSize: 20, letterSpacing: 4, color: "#B9B3A6" }}>PROOF OF FORESIGHT</span>
        </div>
        <Masthead size={20} right={<span style={{ fontFamily: "Mono", fontSize: 18, color: C.ink3, letterSpacing: 2 }}>VERIFIED ON SOLANA</span>} />
        <div style={{ display: "flex", marginTop: 12 }}>
          <Rule double />
        </div>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: headlineSize(c.question, 52), lineHeight: 1.08, letterSpacing: -1, marginTop: 22, maxHeight: 120, overflow: "hidden" }}>
          {c.question}
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontFamily: "Sans", fontWeight: 600, fontSize: 22, color: C.ink3, letterSpacing: 3 }}>BOUGHT {c.side.toUpperCase()} AT</span>
            <span style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              <span style={{ fontFamily: "Serif", fontSize: 150, color, lineHeight: 0.95, letterSpacing: -4 }}>{cents}¢</span>
              <span style={{ fontFamily: "Serif", fontStyle: "italic", fontSize: 36, color: C.ink2 }}>a {cents}% chance, on {day}</span>
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span style={{ fontFamily: "Sans", fontWeight: 600, fontSize: 22, color: C.ink3, letterSpacing: 3 }}>IT HAPPENED</span>
            <span style={{ fontFamily: "Serif", fontSize: 64, color, lineHeight: 1 }}>Resolved {c.resolvedSide.toUpperCase()}</span>
            <span style={{ fontFamily: "Mono", fontSize: 24, color: C.ink2, marginTop: 8 }}>
              {usd(c.usdc)} → {usd(c.shares)} · {mult.toFixed(1)}×
            </span>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24, paddingTop: 14, borderTop: `1px solid ${C.rule}`, fontFamily: "Mono", fontSize: 19, color: C.ink3 }}>
          <span>tx {shortAddr(c.sig)} · market {c.marketId}</span>
          <span>pm-AMM · devnet</span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await ogFonts(), headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, immutable" } },
  );
}
