"use client";

import { useMemo, useRef, useState } from "react";
import type { PricePoint } from "@/lib/history";
import { useNow } from "@/lib/client/use-now";

const W = 760;
const H = 260;
const PAD = { l: 8, r: 44, t: 16, b: 26 };

function fmtTime(t: number, span: number): string {
  const d = new Date(t * 1000);
  if (span < 2 * 86400) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Step chart of the YES price with a hover crosshair. */
export function PriceChart({ points, startTs, endTs }: { points: PricePoint[]; startTs: number; endTs: number }) {
  const now = useNow(15_000, points[points.length - 1]?.t ?? startTs);
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const g = useMemo(() => {
    const t0 = startTs;
    const t1 = Math.max(t0 + 60, Math.min(endTs, Math.max(now, points[points.length - 1]?.t ?? t0)));
    const X = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
    const Y = (p: number) => PAD.t + (1 - p) * (H - PAD.t - PAD.b);
    const pts = points.length ? points : [{ t: t0, p: 0.5 }];
    let d = `M${X(pts[0].t)} ${Y(pts[0].p)}`;
    for (let i = 1; i < pts.length; i++) d += ` H${X(pts[i].t).toFixed(1)} V${Y(pts[i].p).toFixed(1)}`;
    d += ` H${X(t1)}`;
    const area = `${d} V${Y(0)} H${X(pts[0].t)} Z`;
    const ticks = [0, 0.33, 0.66, 1].map((f) => t0 + f * (t1 - t0));
    return { X, Y, d, area, t0, t1, pts, ticks };
  }, [points, startTs, endTs, now]);

  const at = (t: number) => {
    let p = g.pts[0].p;
    for (const pt of g.pts) {
      if (pt.t > t) break;
      p = pt.p;
    }
    return p;
  };
  const last = g.pts[g.pts.length - 1].p;
  const hp = hover !== null ? at(hover) : null;

  return (
    <div className="relative">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full touch-none"
        onPointerMove={(e) => {
          const r = ref.current!.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * W;
          const t = g.t0 + ((x - PAD.l) / (W - PAD.l - PAD.r)) * (g.t1 - g.t0);
          setHover(Math.min(g.t1, Math.max(g.t0, t)));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`YES price history, now ${Math.round(last * 100)}%`}
      >
        <defs>
          <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-yes)" stopOpacity="0.18" />
            <stop offset="1" stopColor="var(--color-yes)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line x1={PAD.l} x2={W - PAD.r} y1={g.Y(p)} y2={g.Y(p)} stroke="var(--color-rule)" strokeDasharray={p === 0.5 ? undefined : "2 4"} />
            <text x={W - PAD.r + 8} y={g.Y(p) + 4} className="fill-ink-3 font-mono text-[11px]">
              {p * 100}%
            </text>
          </g>
        ))}
        {g.ticks.map((t, i) => (
          <text key={i} x={g.X(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"} className="fill-ink-3 font-mono text-[11px]">
            {fmtTime(t, g.t1 - g.t0)}
          </text>
        ))}
        <path d={g.area} fill="url(#pc-fill)" />
        <path d={g.d} fill="none" stroke="var(--color-ink)" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={g.X(g.t1)} cy={g.Y(last)} r={4} fill={last >= 0.5 ? "var(--color-yes)" : "var(--color-no)"} />
        {hover !== null && hp !== null ? (
          <g>
            <line x1={g.X(hover)} x2={g.X(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--color-ink)" strokeDasharray="2 3" />
            <circle cx={g.X(hover)} cy={g.Y(hp)} r={4.5} fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth={2} />
          </g>
        ) : null}
      </svg>
      {hover !== null && hp !== null ? (
        <div
          className="pointer-events-none absolute top-1 rounded-md border border-ink/15 bg-card px-2 py-1 text-[12px] shadow-sm"
          style={{ left: `${(g.X(hover) / W) * 100}%`, transform: `translateX(${g.X(hover) > W * 0.7 ? "-105%" : "8px"})` }}
        >
          <span className="num font-semibold">{(hp * 100).toFixed(1)}%</span>
          <span className="ml-2 text-ink-3">{new Date(hover * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
        </div>
      ) : null}
    </div>
  );
}
