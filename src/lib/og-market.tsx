import { ImageResponse } from "next/og";
import { C, Masthead, Rule, headlineSize, ogFonts, sparkPath } from "./og";
import { questionOf, timeLeft, usd, type MarketSummary } from "./market";

/** The market card image: Blink icon (square 800²) or link preview (wide 1200×630). */
export interface DuelTag {
  side: "yes" | "no";
  by: string;
}

export async function marketCardImage(m: Partial<MarketSummary>, wide: boolean, cache: string, duel?: DuelTag | null): Promise<ImageResponse> {
  const W = wide ? 1200 : 800;
  const H = wide ? 630 : 800;
  const pad = wide ? 64 : 56;
  const q = questionOf(m as MarketSummary);
  const resolved = m.status === "resolved";
  const yes = m.price ?? 0.5;
  const lead = resolved ? (m.winningSide === 1 ? "YES" : "NO") : null;
  const big = Math.round(yes * 100);
  const color = resolved ? (lead === "YES" ? C.yes : C.no) : yes >= 0.5 ? C.yes : C.no;
  const spark = m.spark && m.spark.length > 1 ? m.spark : [m.initialPriceBps ? m.initialPriceBps / 10_000 : 0.5, yes];
  const sparkW = wide ? 420 : W - pad * 2;
  const sparkH = wide ? (duel ? 110 : 150) : duel ? 90 : 120;
  const footer = [m.volume ? `${usd(m.volume, { compact: true })} traded` : null, m.traders ? `${m.traders} traders` : null, resolved ? "resolved" : timeLeft(m.endTs ?? 0)]
    .filter(Boolean)
    .join("  ·  ");

  const odds = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {resolved ? (
        <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
          <span style={{ fontFamily: "Sans", fontWeight: 600, fontSize: 26, color: C.ink3, letterSpacing: 3 }}>RESOLVED</span>
          <span style={{ fontFamily: "Serif", fontSize: wide ? 150 : 140, color, lineHeight: 1 }}>{lead}</span>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
          <span style={{ fontFamily: "Serif", fontSize: wide ? (duel ? 128 : 170) : duel ? 130 : 160, color, lineHeight: 0.9, letterSpacing: -4 }}>{big}%</span>
          <span style={{ fontFamily: "Serif", fontStyle: "italic", fontSize: 40, color: C.ink2 }}>chance of yes</span>
        </div>
      )}
      <div style={{ display: "flex", width: wide ? 520 : W - pad * 2, height: 14, marginTop: 22, borderRadius: 7, overflow: "hidden", background: C.noSoft }}>
        <div style={{ width: `${Math.max(2, Math.min(98, yes * 100))}%`, background: C.yes }} />
        <div style={{ flex: 1, background: C.no }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", width: wide ? 520 : W - pad * 2, marginTop: 10, fontFamily: "Mono", fontSize: 22 }}>
        <span style={{ color: C.yes }}>YES {Math.round(yes * 100)}¢</span>
        <span style={{ color: C.no }}>NO {100 - Math.round(yes * 100)}¢</span>
      </div>
    </div>
  );

  const chart = (
    <svg width={sparkW} height={sparkH} viewBox={`0 0 ${sparkW} ${sparkH}`}>
      <line x1="0" y1={sparkH / 2} x2={sparkW} y2={sparkH / 2} stroke={C.rule} strokeWidth="2" strokeDasharray="4 6" />
      <path d={sparkPath(spark, sparkW, sparkH)} fill="none" stroke={C.ink} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.paper, padding: pad, fontFamily: "Sans", color: C.ink }}>
        {duel ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.ink, color: C.paper, margin: `-${pad}px -${pad}px ${wide ? 28 : 32}px`, padding: `${wide ? 22 : 26}px ${pad}px` }}>
            <span style={{ display: "flex", alignItems: "baseline", gap: 14, fontFamily: "Serif", fontSize: wide ? 46 : 50 }}>
              <span style={{ fontFamily: "Mono", fontSize: wide ? 30 : 32 }}>{duel.by}</span>
              <span>bet</span>
              <span style={{ color: duel.side === "yes" ? "#4ED39A" : "#FF7A6E" }}>{duel.side.toUpperCase()}.</span>
              <span style={{ fontStyle: "italic" }}>Take the other side?</span>
            </span>
            <span style={{ fontFamily: "Sans", fontWeight: 600, fontSize: 20, letterSpacing: 4, color: "#B9B3A6" }}>CHALLENGE</span>
          </div>
        ) : null}
        <Masthead size={wide ? 22 : 20} right={<span style={{ fontFamily: "Mono", fontSize: 18, color: C.ink3, letterSpacing: 2 }}>{(m.meta?.category ?? "MARKET").toUpperCase()}</span>} />
        <div style={{ display: "flex", marginTop: 14 }}>
          <Rule double />
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Serif",
            fontSize: headlineSize(q, wide ? (duel ? 54 : 70) : duel ? 60 : 74),
            lineHeight: 1.05,
            letterSpacing: -1,
            marginTop: wide ? (duel ? 18 : 34) : duel ? 26 : 40,
            maxHeight: wide ? (duel ? 120 : 230) : duel ? 230 : 330,
            overflow: "hidden",
          }}
        >
          {q}
        </div>
        <div style={{ flex: 1 }} />
        {wide ? (
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
            {odds}
            {chart}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            {chart}
            {odds}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 26, paddingTop: 16, borderTop: `1px solid ${C.rule}`, fontFamily: "Mono", fontSize: 19, color: C.ink3 }}>
          <span>{footer}</span>
          <span>pm-AMM · devnet</span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: await ogFonts(), headers: { "Cache-Control": cache } },
  );
}
