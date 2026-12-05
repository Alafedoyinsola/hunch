"use client";

import Link from "next/link";
import { useNames } from "@/lib/client/api";
import { shortAddr } from "@/lib/market";

/** "@alice" if the wallet has claimed a name, otherwise "AbCd…WxYz". */
export function useDisplayName() {
  const { data } = useNames();
  return (addr: string) => (data?.[addr] ? `@${data[addr]}` : shortAddr(addr));
}

/** A trader's name linking to their profile. `you` swaps in "You" for the viewer. */
export function TraderName({ addr, you, className, link = true }: { addr: string; you?: boolean; className?: string; link?: boolean }) {
  const name = useDisplayName();
  const label = you ? "You" : name(addr);
  const named = !you && label.startsWith("@");
  const cls = [named ? "font-sans" : "num", className].filter(Boolean).join(" ");
  if (!link) return <span className={cls} title={addr}>{label}</span>;
  return (
    <Link href={`/u/${addr}`} className={[cls, "hover:underline"].join(" ")} title={addr}>
      {label}
    </Link>
  );
}
