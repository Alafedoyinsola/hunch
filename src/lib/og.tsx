/**
 * Share images (Blink card 1:1 and X / OG card 1.91:1), rendered with next/og.
 * Same editorial system as the app: newsprint paper, ink, serif numerals.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";

export const C = {
  paper: "#F3EFE6",
  paper2: "#EAE4D7",
  ink: "#16140F",
  ink2: "#4A463D",
  ink3: "#8A8476",
  rule: "#D8D0BF",
  yes: "#0B7A4B",
  yesSoft: "#D7EBDF",
  no: "#C8372D",
  noSoft: "#F4DAD4",
};

type Font = { name: string; data: Buffer; weight: 400 | 500 | 600; style: "normal" | "italic" };
let fontsPromise: Promise<Font[]> | null = null;

export function ogFonts(): Promise<Font[]> {
  const dir = join(process.cwd(), "assets", "fonts");
  const load = (f: string) => readFile(join(dir, f));
  return (fontsPromise ??= Promise.all([
    load("InstrumentSerif-Regular.woff"),
    load("InstrumentSerif-Italic.woff"),
    load("Geist-Medium.woff"),
    load("Geist-SemiBold.woff"),
    load("GeistMono-Medium.woff"),
  ]).then(([serif, serifIt, sans, sansSemi, mono]) => [
    { name: "Serif", data: serif, weight: 400, style: "normal" },
    { name: "Serif", data: serifIt, weight: 400, style: "italic" },
    { name: "Sans", data: sans, weight: 500, style: "normal" },
    { name: "Sans", data: sansSemi, weight: 600, style: "normal" },
    { name: "Mono", data: mono, weight: 500, style: "normal" },
  ]));
}

/** Sparkline path for an array of prices in [0, 1]. */
export function sparkPath(points: number[], w: number, h: number): string {
  if (points.length < 2) return `M0 ${h / 2} L${w} ${h / 2}`;
  return points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - Math.min(1, Math.max(0, p)) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function Masthead({ size, right }: { size: number; right?: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: size * 0.4 }}>
        <span style={{ fontFamily: "Serif", fontSize: size * 1.6, color: C.ink, letterSpacing: -0.5 }}>Hunch</span>
        <span style={{ fontFamily: "Mono", fontSize: size * 0.62, color: C.ink3, letterSpacing: 2 }}>PREDICTION MARKETS · SOLANA</span>
      </div>
      {right}
    </div>
  );
}

export function Rule({ double }: { double?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", gap: 3 }}>
      <div style={{ height: 2, background: C.ink, width: "100%" }} />
      {double ? <div style={{ height: 1, background: C.ink, width: "100%" }} /> : null}
    </div>
  );
}

/** Fit a headline: shrink the font as the question gets longer. */
export function headlineSize(text: string, base: number): number {
  const n = text.length;
  if (n <= 40) return base;
  if (n <= 70) return base * 0.84;
  if (n <= 100) return base * 0.72;
  return base * 0.62;
}
