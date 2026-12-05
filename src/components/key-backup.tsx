"use client";

/**
 * Instant-wallet key backup in the wallet menu: set a PIN, then copy the
 * private key (Phantom import format) only after entering it, every time.
 */
import { useCallback, useEffect, useState } from "react";
import { PIN_MAX, PIN_MIN, VaultError, backupStatus, pinProblem, revealSecret, setPin, type Backup } from "@/lib/client/key-vault";
import { useToast } from "@/lib/client/toast";
import { Spinner, cx } from "./ui";

type Step = "idle" | "set" | "copy" | "change";

export function KeyBackup({ mode }: { mode: "locked" | "encrypted" | null }) {
  const toast = useToast();
  const [backup, setBackup] = useState<Backup | null>(null);
  const [step, setStep] = useState<Step>("idle");
  const [pin, setPinValue] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Shown only when the browser blocks the automatic copy; hides itself after 30s. */
  const [revealed, setRevealed] = useState<string | null>(null);

  useEffect(() => {
    if (!revealed) return;
    const t = setTimeout(() => setRevealed(null), 30_000);
    return () => clearTimeout(t);
  }, [revealed]);

  const load = useCallback(() => backupStatus().then((s) => setBackup(s.backup)), []);
  useEffect(() => {
    void load();
  }, [load]);

  function go(s: Step) {
    setStep(s);
    setPinValue("");
    setNext("");
    setConfirm("");
    setError(null);
  }

  async function submit() {
    setError(null);
    const fresh = step === "set" ? pin : next;
    if (step === "set" || step === "change") {
      const p = pinProblem(fresh);
      if (p) return setError(p);
      if (fresh !== confirm) return setError("The PINs don't match.");
    }
    setBusy(true);
    try {
      if (step === "set") {
        await setPin(fresh);
        toast.push({ kind: "success", title: "PIN set", body: "Your key is now locked behind your PIN." });
      } else if (step === "change") {
        await setPin(fresh, pin);
        toast.push({ kind: "success", title: "PIN changed" });
      } else if (step === "copy") {
        const secret = await revealSecret(pin);
        const copied = await navigator.clipboard.writeText(secret).then(
          () => true,
          () => false,
        );
        if (copied) copiedToast();
        else setRevealed(secret);
      }
      go("idle");
      await load();
    } catch (e) {
      setError(e instanceof VaultError ? e.message : "Something went wrong. Try again.");
      if (e instanceof VaultError && e.code === "locked") setPinValue("");
    } finally {
      setBusy(false);
    }
  }

  function copiedToast() {
    toast.push({ kind: "info", title: "Private key copied", body: "Paste it into Phantom's Import Private Key, then copy something else to clear your clipboard. Never share it." });
  }

  const lockNote =
    mode === "locked"
      ? "Trades are signed by a key your browser locks away; nothing on the page can read it."
      : "Your key is stored encrypted in this browser and never sent anywhere.";

  return (
    <div className="mt-3 rounded-xl border border-dashed border-ink/25 p-3 text-[12px] leading-relaxed text-ink-2">
      <div className="flex gap-2.5">
        <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-yes" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <rect x="4" y="9" width="12" height="8" rx="2" />
          <path d="M7 9V6.5a3 3 0 0 1 6 0V9" strokeLinecap="round" />
        </svg>
        <p>
          <span className="font-semibold text-ink">Test wallet in this browser.</span> {lockNote}{" "}
          {backup === "pin" ? "Copying the key needs your PIN." : backup === "device" ? "Set a PIN to back up and copy your key." : null}
        </p>
      </div>

      {revealed ? (
        <div className="mt-3 rounded-lg border border-no/40 bg-no-soft/40 p-2.5">
          <p className="text-[11px] font-semibold text-no-deep">Your private key. Anyone with it controls this wallet. Hides in 30s.</p>
          <code className="num mt-1.5 block select-all break-all rounded-md bg-card p-2 text-[11px] text-ink">{revealed}</code>
          <div className="mt-2 flex gap-3 text-[12px] font-semibold">
            <button
              className="text-ink underline underline-offset-2"
              onClick={() =>
                void navigator.clipboard.writeText(revealed).then(
                  () => {
                    copiedToast();
                    setRevealed(null);
                  },
                  () => toast.push({ kind: "error", title: "Couldn't copy", body: "Select the key and copy it manually." }),
                )
              }
            >
              Copy
            </button>
            <button className="text-ink-2 hover:text-ink" onClick={() => setRevealed(null)}>
              Hide
            </button>
          </div>
        </div>
      ) : null}

      {step === "idle" ? (
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 pl-[26px] font-semibold text-ink">
          {backup === "device" ? (
            <button className="underline underline-offset-2" onClick={() => go("set")}>
              Set a PIN
            </button>
          ) : null}
          {backup === "pin" ? (
            <>
              <button className="underline underline-offset-2" onClick={() => go("copy")}>
                Copy private key
              </button>
              <button className="text-ink-2 underline underline-offset-2" onClick={() => go("change")}>
                Change PIN
              </button>
            </>
          ) : null}
          {backup === "none" ? <span className="font-normal text-ink-3">This older wallet&apos;s key can&apos;t be copied.</span> : null}
        </div>
      ) : (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {step === "copy" || step === "change" ? <PinInput label={step === "copy" ? "Your PIN" : "Current PIN"} value={pin} onChange={setPinValue} autoFocus /> : null}
          {step === "set" ? <PinInput label={`New PIN (${PIN_MIN}–${PIN_MAX} digits)`} value={pin} onChange={setPinValue} autoFocus /> : null}
          {step === "change" ? <PinInput label={`New PIN (${PIN_MIN}–${PIN_MAX} digits)`} value={next} onChange={setNext} /> : null}
          {step === "set" || step === "change" ? <PinInput label="Repeat new PIN" value={confirm} onChange={setConfirm} /> : null}
          {step === "set" ? <p className="text-[11px] text-ink-3">There&apos;s no reset: if you forget it, you can still trade here but can&apos;t copy the key.</p> : null}
          {error ? (
            <p role="alert" className="font-semibold text-no">
              {error}
            </p>
          ) : null}
          <div className="flex items-center gap-2 pt-1">
            <button type="submit" disabled={busy} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-4 text-[12px] font-semibold text-paper disabled:opacity-50">
              {busy ? <Spinner className="size-3" /> : null}
              {step === "copy" ? "Copy key" : step === "set" ? "Set PIN" : "Change PIN"}
            </button>
            <button type="button" onClick={() => go("idle")} className="h-8 px-2 text-[12px] font-semibold text-ink-2 hover:text-ink">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function PinInput({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label className="block">
      <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={PIN_MAX}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        className={cx("num mt-1 h-9 w-full rounded-lg border border-ink/20 bg-card px-3 text-[16px] tracking-[0.3em] outline-none focus:border-ink")}
      />
    </label>
  );
}
