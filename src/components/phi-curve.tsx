"use client";

/**
 * The pm-AMM, drawn honestly. x = net demand for YES in dollars (y − x of the
 * pool), y = price. The curve is P = Φ(d / L_eff). A trade moves the dot along
 * the curve by exactly the shares it mints. Ghost curves show the same market
 * at open (flatter: deep liquidity) and near close (steeper: L_eff = L₀√(T−t)
 * shrinks, so each dollar moves the odds more). That decay is the pm-AMM's
 * defining trick: LPs face the same loss rate (uniform LVR) all the way to expiry.
 */
import { motion } from "motion/react";
import { useMemo } from "react";
import { useNow } from "@/lib/client/use-now";
import { Phi, PhiInv, accrue, lEffective, type CurveState } from "@/lib/pm-math";
import { cx } from "./ui";

const W = 600;
const H = 260;
const PAD = { l: 34, r: 12, t: 14, b: 30 };

function niceStep(span: number): number {
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
}

export function PhiCurve({
  state,
  startTs,
  previewPrice,
  side,
  className,
  compact,
}: {
  state: CurveState;
  startTs: number;
  /** YES price after a previewed trade. */
  previewPrice?: number | null;
  side?: "yes" | "no";
  className?: string;
  compact?: boolean;
}) {
  // Clock read after mount: identical server/client first render.
  const now = Math.floor(useNow(30_000, state.lastAccrualTs));
  const geo = useMemo(() => {
    const { lEff, price } = accrue(state, now);
    const L = lEff > 0 ? lEff : 1;
    const span = 3.4 * L;
    const d0 = L * PhiInv(price);
    // Keep the dot near the middle when the market is lopsided.
    const center = Math.max(-1.2 * L, Math.min(1.2 * L, d0));
    const lo = center - span;
    const hi = center + span;
    const iw = W - PAD.l - PAD.r;
    const ih = H - PAD.t - PAD.b;
    const X = (d: number) => PAD.l + ((d - lo) / (hi - lo)) * iw;
    const Y = (p: number) => PAD.t + (1 - p) * ih;
    const path = (l: number) => {
      const n = 120;
      let s = "";
      for (let i = 0; i <= n; i++) {
        const d = lo + ((hi - lo) * i) / n;
        s += `${i ? "L" : "M"}${X(d).toFixed(1)} ${Y(Phi(d / l)).toFixed(1)}`;
      }
      return s;
    };
    const tOpen = state.endTs - startTs;
    const lOpen = lEffective(state.lZero, tOpen);
    const lLate = lEffective(state.lZero, Math.max(60, Math.min(3600, (state.endTs - now) * 0.1)));
    const step = niceStep((hi - lo) / 1e6);
    const ticks: { x: number; label: string }[] = [];
    for (let k = -6; k <= 6; k++) {
      const dd = d0 + k * step * 1e6;
      if (dd <= lo || dd >= hi || k === 0) continue;
      const v = k * step;
      ticks.push({ x: X(dd), label: `${v > 0 ? "+" : "−"}$${Math.abs(v) >= 1000 ? `${Math.abs(v) / 1000}k` : Math.abs(v)}` });
    }
    return { L, d0, X, Y, path, lOpen, lLate, price, ticks };
  }, [state, startTs, now]);

  const p1 = previewPrice ?? null;
  const d1 = p1 !== null ? geo.L * PhiInv(Math.min(0.9999, Math.max(0.0001, p1))) : null;
  const seg = useMemo(() => {
    if (d1 === null) return null;
    const a = Math.min(geo.d0, d1);
    const b = Math.max(geo.d0, d1);
    let s = "";
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const d = a + ((b - a) * i) / n;
      s += `${i ? "L" : "M"}${geo.X(d).toFixed(1)} ${geo.Y(Phi(d / geo.L)).toFixed(1)}`;
    }
    return s;
  }, [d1, geo]);
  const color = side === "no" ? "var(--color-no)" : "var(--color-yes)";

  return (
    <div className={cx("relative", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="pm-AMM pricing curve">
        {/* grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line x1={PAD.l} x2={W - PAD.r} y1={geo.Y(p)} y2={geo.Y(p)} stroke="var(--color-rule)" strokeDasharray={p === 0.5 ? "0" : "2 4"} strokeWidth={p === 0.5 ? 1 : 1} />
            <text x={PAD.l - 8} y={geo.Y(p) + 4} textAnchor="end" className="fill-ink-3 font-mono text-[10px]">
              {p * 100}%
            </text>
          </g>
        ))}
        {geo.ticks.map((t) => (
          <text key={t.label} x={t.x} y={H - 10} textAnchor="middle" className="fill-ink-3 font-mono text-[10px]">
            {t.label}
          </text>
        ))}
        {/* ghost curves: at open (flatter) and near close (steeper) */}
        {!compact && geo.lOpen > geo.L * 1.05 ? <path d={geo.path(geo.lOpen)} fill="none" stroke="var(--color-ink-3)" strokeWidth={1} strokeDasharray="1 4" strokeLinecap="round" /> : null}
        {!compact ? <path d={geo.path(geo.lLate)} fill="none" stroke="var(--color-ink-3)" strokeWidth={1} strokeDasharray="5 4" opacity={0.6} /> : null}
        {/* the live curve */}
        <path d={geo.path(geo.L)} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinecap="round" />
        {seg ? <motion.path d={seg} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35 }} key={seg} /> : null}
        {/* current price */}
        <line x1={geo.X(geo.d0)} x2={geo.X(geo.d0)} y1={geo.Y(geo.price)} y2={H - PAD.b} stroke="var(--color-ink)" strokeDasharray="2 3" opacity={0.4} />
        <circle cx={geo.X(geo.d0)} cy={geo.Y(geo.price)} r={6} fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth={2} />
        {d1 !== null && p1 !== null ? (
          <motion.circle
            initial={false}
            animate={{ cx: geo.X(d1), cy: geo.Y(p1) }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
            r={7}
            fill={color}
            stroke="var(--color-card)"
            strokeWidth={2}
          />
        ) : null}
      </svg>
      {!compact ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 pl-[6%] text-[11px] text-ink-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[2px] w-4 bg-ink" /> now
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t border-dotted border-ink-3" /> at open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t border-dashed border-ink-3" /> near close
          </span>
          <span className="ml-auto pr-2 font-mono">x: net $ demand for YES</span>
        </div>
      ) : null}
    </div>
  );
}
