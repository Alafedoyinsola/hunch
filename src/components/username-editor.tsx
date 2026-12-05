"use client";

import { useEffect, useState } from "react";
import { useAction } from "@/lib/client/action";
import { NAME_MAX, nameProblem, normalizeName } from "@/lib/names";
import { Spinner, cx } from "./ui";

type Check = { name: string; ok: boolean; owner: string | null; problem: string | null };

/** Pick or change your @name. Saving signs a tiny memo, like posting a take. */
export function UsernameEditor({ current, me, onDone }: { current: string | null; me: string; onDone: () => void }) {
  const { run, busy } = useAction();
  const [value, setValue] = useState(current ?? "");
  const [check, setCheck] = useState<Check | null>(null);
  const name = normalizeName(value);
  const local = name ? nameProblem(name) : null;
  const same = name === (current ?? "");

  useEffect(() => {
    if (!name || local || same) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/names?check=${encodeURIComponent(name)}`, { signal: ctl.signal })
        .then((r) => r.json() as Promise<Check>)
        .then(setCheck)
        .catch(() => {});
    }, 300);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [name, local, same]);

  const fresh = check?.name === name ? check : null;
  const taken = fresh && !fresh.ok && fresh.owner && fresh.owner !== me;
  const status = !name
    ? current
      ? { tone: "muted", text: "Saving empty clears your name." }
      : { tone: "muted", text: "3–20 letters, numbers or _." }
    : local
      ? { tone: "bad", text: local }
      : same
        ? { tone: "muted", text: "That's your name now." }
        : taken
          ? { tone: "bad", text: `@${name} is taken.` }
          : fresh?.ok
            ? { tone: "good", text: `@${name} is available.` }
            : { tone: "muted", text: "Checking…" };
  const canSave = !busy && !same && (!name || (!local && !!fresh?.ok));

  async function save() {
    if (!canSave) return;
    const r = await run({ url: "/api/names", body: { name }, marketId: "names", pending: name ? `Claiming @${name}` : "Clearing your name", success: name ? `You're @${name}` : "Name cleared" });
    if (r) onDone();
  }

  return (
    <form
      className="mt-3 w-full max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex items-center gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center rounded-full border border-paper/25 bg-paper/[0.06] pl-4 pr-2 focus-within:border-paper/70">
          <span className="text-[17px] text-paper/50">@</span>
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\s/g, "").slice(0, NAME_MAX + 1))}
            onKeyDown={(e) => e.key === "Escape" && onDone()}
            placeholder="yourname"
            aria-label="Username"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent pl-0.5 text-[17px] font-semibold text-paper outline-none placeholder:text-paper/35"
          />
        </label>
        <button type="submit" disabled={!canSave} className="inline-flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-ink disabled:opacity-40">
          {busy ? <Spinner className="size-3.5" /> : null}
          Save
        </button>
        <button type="button" onClick={onDone} className="h-11 px-2 text-[13px] font-semibold text-paper/60 hover:text-paper">
          Cancel
        </button>
      </div>
      <p className={cx("mt-1.5 pl-4 text-[12px]", status.tone === "bad" ? "text-[#FF8A7E]" : status.tone === "good" ? "text-[#4ED39A]" : "text-paper/55")} aria-live="polite">
        {status.text} <span className="text-paper/40">Saved on-chain; first come, first served.</span>
      </p>
    </form>
  );
}
