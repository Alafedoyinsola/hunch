export const DURATIONS = [
  { label: "1 hour", value: "1h", secs: 3600 },
  { label: "1 day", value: "1d", secs: 86400 },
  { label: "3 days", value: "3d", secs: 3 * 86400 },
  { label: "1 week", value: "1w", secs: 7 * 86400 },
  { label: "1 month", value: "1m", secs: 30 * 86400 },
] as const;

export function durationSecs(v: string | null): number | null {
  if (!v) return null;
  const preset = DURATIONS.find((d) => d.value === v);
  if (preset) return preset.secs;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}
