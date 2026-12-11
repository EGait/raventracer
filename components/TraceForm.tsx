"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toWalletAddress } from "@/lib/walletInput";

export function TraceForm() {
  const router = useRouter();
  const [wallet, setWallet] = useState("");
  const [since, setSince] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await toWalletAddress(wallet);
    setBusy(false);
    if ("error" in r) {
      setError(r.error);
      return;
    }
    router.push(`/trace/${r.address}${since ? `?since=${since}` : ""}`);
  }

  return (
    <form onSubmit={onSubmit} className="@container mt-6">
      <label htmlFor="wallet" className="mb-2 block text-sm font-semibold">
        Drained wallet address
      </label>
      <div className="flex flex-col gap-2 @md:flex-row">
        <input
          id="wallet"
          value={wallet}
          onChange={(e) => {
            setWallet(e.target.value);
            setError(null);
          }}
          placeholder="Drained wallet or name.sol"
          autoComplete="off"
          spellCheck={false}
          className="flex-1 rounded-lg border-2 border-muted/40 bg-background px-4 py-3 font-mono text-base outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
        <button type="submit" disabled={busy} className="rounded-lg bg-accent px-6 py-3 font-semibold text-white hover:opacity-90 disabled:opacity-60">
          {busy ? "Looking up…" : "Trace funds"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        <label htmlFor="since">Drain happened on or after (optional)</label>
        <input
          id="since"
          type="date"
          value={since}
          onChange={(e) => setSince(e.target.value)}
          className="rounded-md border border-border bg-surface px-2 py-1 text-foreground"
        />
      </div>
      <p className="mt-2 text-xs text-muted">Public address only. Never paste a seed phrase or private key anywhere.</p>
    </form>
  );
}
