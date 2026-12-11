"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toWalletAddress } from "@/lib/walletInput";

export function MoneyForm() {
  const router = useRouter();
  const [wallet, setWallet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const go = (addr: string) => router.push(`/money/${addr}`);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await toWalletAddress(wallet);
    setBusy(false);
    if ("error" in r) {
      setError(r.error);
      return;
    }
    go(r.address);
  }

  return (
    <form onSubmit={onSubmit} className="@container mt-6">
      <label htmlFor="money-wallet" className="mb-2 block text-sm font-semibold">
        Your wallet address
      </label>
      <div className="flex flex-col gap-2 @md:flex-row">
        <input
          id="money-wallet"
          value={wallet}
          onChange={(e) => {
            setWallet(e.target.value);
            setError(null);
          }}
          placeholder="Wallet address or name.sol"
          autoComplete="off"
          spellCheck={false}
          className="flex-1 rounded-lg border-2 border-muted/40 bg-background px-4 py-3 font-mono text-base outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
        <button type="submit" disabled={busy} className="rounded-lg bg-accent px-6 py-3 font-semibold text-white hover:opacity-90 disabled:opacity-60">
          {busy ? "Looking up…" : "Show me"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
    </form>
  );
}
