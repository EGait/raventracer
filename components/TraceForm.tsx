"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FormNote } from "@/components/FormNote";
import { inputKind, track } from "@/lib/analytics";
import { useExampleFill } from "@/lib/exampleFill";
import { toWalletAddress } from "@/lib/walletInput";

export function TraceForm() {
  const router = useRouter();
  const [wallet, setWallet] = useState("");
  const [since, setSince] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pressed, setPressed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Clicking an example types it in here and presses the button, so visitors see how to use the form.
  useExampleFill("trace", {
    input,
    setAddress: (v) => {
      setWallet(v);
      setError(null);
    },
    setDate: setSince,
    setPressed,
    go: (href) => {
      track("trace_start", { source: "example", input: "address", has_date: href.includes("since=") });
      setBusy(true);
      router.push(href);
    },
  });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await toWalletAddress(wallet);
    setBusy(false);
    if ("error" in r) {
      track("lookup_error", { form: "trace", reason: inputKind(wallet) === "sol_name" ? "name_not_found" : "invalid" });
      setError(r.error);
      return;
    }
    track("trace_start", { source: "form", input: inputKind(wallet), has_date: Boolean(since) });
    router.push(`/trace/${r.address}${since ? `?since=${since}` : ""}`);
  }

  return (
    <form onSubmit={onSubmit} className="@container mt-8">
      {/* Address wide, date narrow, side by side once the card is wide enough; stacked otherwise. */}
      <div className="grid items-end gap-3 @sm:grid-cols-[minmax(0,1fr)_9.5rem]">
        <div>
          <label htmlFor="wallet" className="mb-2 block text-sm font-semibold">
            Wallet address
          </label>
          <input
          ref={input}
          id="wallet"
          value={wallet}
          onChange={(e) => {
            setWallet(e.target.value);
            setError(null);
          }}
          placeholder="Wallet or name.sol"
          autoComplete="off"
          spellCheck={false}
            className="w-full rounded-lg border-2 border-muted/40 bg-background px-4 py-3 font-mono text-base outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30"
          />
        </div>
        <div>
          <label htmlFor="since" className="mb-2 block text-sm font-semibold" title="Trace transfers on or after this date">
            Start date <span className="font-normal text-muted">(optional)</span>
          </label>
          {/* iPhone Safari shows an empty date box as blank and gives it its own minimum width:
              keep it inside the card and show a hint there (other browsers already show mm/dd/yyyy). */}
          <div className="relative min-w-0">
            <input
              id="since"
              type="date"
              value={since}
              onChange={(e) => setSince(e.target.value)}
              className="date-input block h-[3.25rem] w-full min-w-0 rounded-lg border-2 border-muted/40 bg-background px-3 py-3 text-base text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
            {!since && (
              <span aria-hidden className="date-hint pointer-events-none absolute inset-y-0 left-3.5 items-center text-base text-muted">
                Any date
              </span>
            )}
          </div>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className={`mt-3 w-full rounded-lg bg-accent px-6 py-3 font-semibold text-white transition hover:opacity-90 disabled:opacity-60 ${
          pressed ? "scale-[0.98] opacity-90 ring-4 ring-accent/30" : ""
        }`}
      >
        {busy ? "Looking up…" : "Trace funds"}
      </button>
      <FormNote icon="lock">Public address only. Never paste a seed phrase or private key anywhere.</FormNote>
    </form>
  );
}
