"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { isSolanaAddress } from "@/lib/solana";

export function TraceForm() {
  const router = useRouter();
  const [wallet, setWallet] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const addr = wallet.trim();
    if (!isSolanaAddress(addr)) {
      setError("That doesn't look like a Solana wallet address.");
      return;
    }
    router.push(`/trace/${addr}`);
  }

  return (
    <form onSubmit={onSubmit} className="mt-8">
      <label htmlFor="wallet" className="sr-only">
        Drained wallet address
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="wallet"
          value={wallet}
          onChange={(e) => {
            setWallet(e.target.value);
            setError(null);
          }}
          placeholder="Paste the drained wallet address"
          autoComplete="off"
          spellCheck={false}
          className="flex-1 rounded-lg border border-border bg-surface px-4 py-3 font-mono text-sm outline-none focus:border-accent"
        />
        <button type="submit" className="rounded-lg bg-accent px-6 py-3 font-semibold text-white hover:opacity-90">
          Trace funds
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
      <p className="mt-2 text-xs text-muted">Public address only. Never paste a seed phrase or private key anywhere.</p>
    </form>
  );
}
