"use client";

/**
 * A working Blink, rendered from the market's real Action JSON (the same
 * response X / wallets fetch). Clicking a button runs the real Action.
 */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ActionGetResponse, LinkedAction } from "@/lib/actions";
import { useAction } from "@/lib/client/action";
import { Spinner, cx } from "./ui";

export function BlinkPreview({ url, marketId, static: staticAction, live = true }: { url?: string; marketId?: string; static?: ActionGetResponse; live?: boolean }) {
  const { data, isLoading } = useQuery({
    queryKey: ["blink", url],
    queryFn: async () => (await (await fetch(url!)).json()) as ActionGetResponse,
    enabled: !!url && !staticAction,
    refetchInterval: 10_000,
  });
  const action = staticAction ?? data;
  const { run, busy } = useAction();
  const [values, setValues] = useState<Record<string, string>>({});
  const [running, setRunning] = useState<string | null>(null);

  if (!action) {
    return <div className={cx("rounded-2xl border border-[#2f3336] bg-black p-3", isLoading && "animate-pulse")} style={{ aspectRatio: "1 / 1.45" }} />;
  }

  const links = action.links?.actions ?? [];
  const buttons = links.filter((l) => !l.parameters?.length);
  const forms = links.filter((l) => l.parameters?.length);

  async function go(l: LinkedAction, filled?: Record<string, string>) {
    if (!live) return;
    let href = l.href;
    for (const [k, v] of Object.entries(filled ?? {})) href = href.replace(`{${k}}`, encodeURIComponent(v));
    setRunning(l.label);
    await run({ url: href, marketId, pending: l.label, success: "Done via Blink." });
    setRunning(null);
  }

  return (
    // Styled like a Blink inside an X post (dark), to show what people will see.
    <div className="overflow-hidden rounded-2xl border border-[#2f3336] bg-black text-[#e7e9ea] shadow-[0_10px_30px_-12px_rgba(0,0,0,.45)]">
      <div className="p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={action.icon} alt="" className="aspect-square w-full rounded-xl bg-[#16181c] object-cover" />
        <div className="mt-3 flex items-center gap-1.5 text-[12px] text-[#71767b]">
          <span className="inline-block size-2 rounded-full bg-[#1d9bf0]" />
          {hostOf(action.icon)}
        </div>
        <p className="mt-1 text-[15px] font-bold leading-snug">{action.title}</p>
        <p className="mt-1 line-clamp-3 whitespace-pre-line text-[13px] leading-snug text-[#a8acb0]">{action.description}</p>
        {action.error ? <p className="mt-2 text-[13px] text-[#f4212e]">{action.error.message}</p> : null}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {buttons.map((b) => (
            <button
              key={b.label}
              disabled={action.disabled || busy}
              onClick={() => go(b)}
              className={cx(
                "flex h-9 items-center justify-center gap-2 rounded-full text-[13px] font-bold transition-colors disabled:opacity-50",
                buttons.length === 1 && "col-span-2",
                b.label.startsWith("NO") ? "bg-[#2a1a19] text-[#ff8a80] hover:bg-[#3a201e]" : b.label.startsWith("YES") ? "bg-[#10251b] text-[#6ee7a8] hover:bg-[#143222]" : "bg-[#1d9bf0] text-white hover:bg-[#1a8cd8]",
              )}
            >
              {running === b.label ? <Spinner className="size-3.5" /> : null}
              {b.label}
            </button>
          ))}
        </div>
        {forms.map((f) => (
          <form
            key={f.label}
            className="mt-2 flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void go(f, { ...defaultsFor(f), ...values });
            }}
          >
            {f.parameters!.map((p) =>
              p.type === "radio" || p.type === "select" ? (
                <div key={p.name} className="flex gap-2">
                  {p.options?.map((o) => {
                    const on = (values[p.name] ?? p.options?.find((x) => x.selected)?.value) === o.value;
                    return (
                      <button
                        type="button"
                        key={o.value}
                        onClick={() => setValues((v) => ({ ...v, [p.name]: o.value }))}
                        className={cx("flex-1 rounded-full border px-3 py-1.5 text-[12px] font-bold", on ? "border-[#1d9bf0] text-[#1d9bf0]" : "border-[#2f3336] text-[#a8acb0]")}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div key={p.name} className="flex items-center gap-2 rounded-full border border-[#2f3336] pl-4 pr-1">
                  <input
                    type={p.type === "number" ? "number" : "text"}
                    placeholder={p.label}
                    min={p.min}
                    max={p.max}
                    required={p.required}
                    value={values[p.name] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [p.name]: e.target.value }))}
                    className="h-9 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-[#71767b]"
                  />
                  <button type="submit" disabled={action.disabled || busy} className="h-7 rounded-full bg-[#1d9bf0] px-3 text-[12px] font-bold text-white disabled:opacity-50">
                    {running === f.label ? <Spinner className="size-3" /> : f.label}
                  </button>
                </div>
              ),
            )}
          </form>
        ))}
      </div>
    </div>
  );
}

/** Fill radio defaults when a form is submitted without touching them. */
export function defaultsFor(l: LinkedAction): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of l.parameters ?? []) {
    const sel = p.options?.find((o) => o.selected);
    if (sel) out[p.name] = sel.value;
  }
  return out;
}

function hostOf(u: string): string {
  try {
    return new URL(u).host;
  } catch {
    return "hunch";
  }
}
