"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useId, type ComponentProps, type ReactNode } from "react";
import type { MarketStatus } from "@/lib/market";
import { useNow } from "@/lib/client/use-now";

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(" ");
}

/** A number that tweens to its new value (odds ticking as the market moves). */
export function Tween({ value, format, className }: { value: number; format: (v: number) => string; className?: string }) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(v));
  useEffect(() => {
    const c = animate(mv, value, { duration: 0.6, ease: [0.25, 1, 0.5, 1] });
    return c.stop;
  }, [value, mv]);
  return <motion.span className={className}>{text}</motion.span>;
}

export function Sparkline({ points, width = 120, height = 36, className, strokeWidth = 1.5 }: { points: number[]; width?: number; height?: number; className?: string; strokeWidth?: number }) {
  const id = useId();
  if (points.length < 2) return <svg width={width} height={height} className={className} />;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * width, height - 2 - Math.min(1, Math.max(0, p)) * (height - 4)] as const);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = xy[xy.length - 1];
  const up = points[points.length - 1] >= points[0];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={up ? "var(--color-yes)" : "var(--color-no)"} stopOpacity="0.16" />
          <stop offset="1" stopColor={up ? "var(--color-yes)" : "var(--color-no)"} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" x2={width} y1={height / 2} y2={height / 2} stroke="var(--color-rule)" strokeDasharray="2 3" />
      <path d={`${d} L${width} ${height} L0 ${height} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill={up ? "var(--color-yes)" : "var(--color-no)"} />
    </svg>
  );
}

export function OddsBar({ price, className, height = 6 }: { price: number; className?: string; height?: number }) {
  const pct = Math.max(1.5, Math.min(98.5, price * 100));
  return (
    <div className={cx("flex w-full overflow-hidden rounded-full bg-no", className)} style={{ height }} role="img" aria-label={`${Math.round(price * 100)}% yes`}>
      <motion.div className="h-full bg-yes" initial={false} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
      <div className="h-full w-[2px] bg-paper" />
    </div>
  );
}

export function StatusPill({ status, winningSide }: { status: MarketStatus; winningSide?: number }) {
  if (status === "open") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-card px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
        <span className="size-1.5 animate-pulse-dot rounded-full bg-no" />
        Live
      </span>
    );
  }
  if (status === "awaiting") {
    return <span className="inline-flex items-center rounded-full border border-ink/15 bg-paper-2 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-2">Awaiting result</span>;
  }
  const yes = winningSide === 1;
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-paper", yes ? "bg-yes" : "bg-no")}>
      Resolved {yes ? "Yes" : "No"}
    </span>
  );
}

export function Countdown({ endTs, className }: { endTs: number; className?: string }) {
  const now = useNow(1000);
  if (!now) return <span className={className}>&nbsp;</span>;
  const s = Math.max(0, Math.floor(endTs - now));
  if (s === 0) return <span className={className}>Closed</span>;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return <span className={cx("num", className)}>{d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m` : `${pad(h)}:${pad(m)}:${pad(sec)}`}</span>;
}

export function Button({
  variant = "ink",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: "ink" | "yes" | "no" | "ghost" | "paper"; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      {...props}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold transition-[transform,background-color,box-shadow,color] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
        size === "sm" && "h-8 px-3.5 text-[13px]",
        size === "md" && "h-10 px-5 text-[14px]",
        size === "lg" && "h-12 px-6 text-[15px]",
        variant === "ink" && "bg-ink text-paper shadow-[0_1px_0_0_rgba(0,0,0,.4)] hover:bg-ink-2",
        variant === "yes" && "bg-yes text-paper hover:bg-yes-deep",
        variant === "no" && "bg-no text-paper hover:bg-no-deep",
        variant === "paper" && "border border-ink bg-card text-ink hover:bg-paper-2",
        variant === "ghost" && "text-ink-2 hover:bg-paper-2 hover:text-ink",
        className,
      )}
    />
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)} aria-hidden />;
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-2xl border border-ink/12 bg-card", className)}>{children}</div>;
}

export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("kicker", className)}>{children}</p>;
}
