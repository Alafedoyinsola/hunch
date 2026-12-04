"use client";

import { useSyncExternalStore } from "react";

const KEY = "hunch:theme";
type Theme = "light" | "dark";

function current(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}
function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

/** Sun/moon switch. The initial class is set before paint by the inline script in the layout. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, current, () => "light" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      onClick={() => {
        const root = document.documentElement;
        root.classList.add("theme-switching");
        root.classList.toggle("dark", next === "dark");
        localStorage.setItem(KEY, next);
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#0a0b0d" : "#f4f1ea");
        setTimeout(() => root.classList.remove("theme-switching"), 350);
      }}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className="relative grid size-8 place-items-center overflow-hidden rounded-full border border-ink/15 bg-card text-ink-2 hover:text-ink"
    >
      <svg viewBox="0 0 24 24" className="size-[17px] transition-transform duration-500 [transition-timing-function:var(--ease-out-quart)] dark:-rotate-90 dark:scale-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg viewBox="0 0 24 24" className="absolute size-[16px] rotate-90 scale-0 transition-transform duration-500 [transition-timing-function:var(--ease-out-quart)] dark:rotate-0 dark:scale-100" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
      </svg>
    </button>
  );
}

/** Runs before first paint: saved choice, else the OS preference. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(t==="dark")document.documentElement.classList.add("dark")}catch(e){}})()`;
