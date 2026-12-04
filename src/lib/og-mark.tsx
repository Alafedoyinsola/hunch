import { C } from "./og";

/** The Hunch mark (same drawing as app/icon.svg), for next/og images. */
export function HunchMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32">
      <rect width="32" height="32" rx="7" fill={C.ink} />
      <path d="M5 24.5C11 24.5 12.5 23.5 14.5 19.5S18 9 27 8.5" fill="none" stroke={C.paper} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="17.6" cy="13.2" r="3.4" fill="#F2DC6B" stroke={C.ink} strokeWidth="1.4" />
    </svg>
  );
}
