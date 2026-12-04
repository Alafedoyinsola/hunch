"use client";

import { useSyncExternalStore } from "react";

/**
 * One shared clock per tick interval. Server render (and hydration) sees
 * `initial`, so the first client render matches the HTML; after that every
 * subscriber reads the same timestamp, updated once per tick.
 */
interface Clock {
  value: number;
  subs: Set<() => void>;
  timer: ReturnType<typeof setInterval> | null;
  subscribe: (cb: () => void) => () => void;
  read: () => number;
}
const clocks = new Map<number, Clock>();

function clock(ms: number): Clock {
  const existing = clocks.get(ms);
  if (existing) return existing;
  const c: Clock = {
    value: 0,
    subs: new Set(),
    timer: null,
    subscribe(cb) {
      c.subs.add(cb);
      if (!c.timer) {
        c.timer = setInterval(() => {
          c.value = Date.now() / 1000;
          c.subs.forEach((f) => f());
        }, ms);
      }
      return () => {
        c.subs.delete(cb);
        if (!c.subs.size && c.timer) {
          clearInterval(c.timer);
          c.timer = null;
        }
      };
    },
    read() {
      // Refresh a stale reading (e.g. the clock was idle with no subscribers).
      const t = Date.now() / 1000;
      if (t - c.value > (2 * ms) / 1000) c.value = t;
      return c.value;
    },
  };
  clocks.set(ms, c);
  return c;
}

/** Unix seconds, ticking every `ms`. `initial` during SSR and hydration. */
export function useNow(ms = 1000, initial = 0): number {
  const c = clock(ms);
  return useSyncExternalStore(c.subscribe, c.read, () => initial);
}
