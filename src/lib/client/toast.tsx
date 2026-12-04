"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export interface Toast {
  id: number;
  kind: "info" | "success" | "error" | "pending";
  title: string;
  body?: string;
  href?: string;
}

const Ctx = createContext<{ push: (t: Omit<Toast, "id">, ttl?: number) => number; update: (id: number, t: Partial<Toast>, ttl?: number) => void } | null>(null);

export function useToast() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useToast outside <Toaster>");
  return v;
}

let seq = 0;

export function Toaster({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const schedule = useCallback((id: number, ttl?: number) => {
    if (ttl) setTimeout(() => dismiss(id), ttl);
  }, [dismiss]);
  const push = useCallback(
    (t: Omit<Toast, "id">, ttl = t.kind === "pending" ? 0 : 6000) => {
      const id = ++seq;
      setToasts((ts) => [...ts.slice(-3), { ...t, id }]);
      schedule(id, ttl);
      return id;
    },
    [schedule],
  );
  const update = useCallback(
    (id: number, t: Partial<Toast>, ttl = 6000) => {
      setToasts((ts) => ts.map((x) => (x.id === id ? { ...x, ...t } : x)));
      schedule(id, ttl);
    },
    [schedule],
  );
  return (
    <Ctx.Provider value={{ push, update }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40 }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
              className="pointer-events-auto rounded-xl border border-ink/90 bg-card px-4 py-3 shadow-[4px_4px_0_0_var(--color-ink)]"
            >
              <div className="flex items-start gap-3">
                <span
                  className={
                    "mt-1.5 size-2 shrink-0 rounded-full " +
                    (t.kind === "success" ? "bg-yes" : t.kind === "error" ? "bg-no" : t.kind === "pending" ? "animate-pulse bg-ink-3" : "bg-ink")
                  }
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold leading-snug">{t.title}</p>
                  {t.body ? <p className="mt-0.5 text-[13px] leading-snug text-ink-2">{t.body}</p> : null}
                  {t.href ? (
                    <a href={t.href} target="_blank" rel="noreferrer" className="kicker mt-1.5 inline-block hover:text-ink">
                      View on Solscan ↗
                    </a>
                  ) : null}
                </div>
                <button onClick={() => dismiss(t.id)} className="text-ink-3 hover:text-ink" aria-label="Dismiss">
                  ×
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
