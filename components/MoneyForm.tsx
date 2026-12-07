"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toWalletAddress } from "@/lib/walletInput";

type Provider = { connect: () => Promise<{ publicKey: { toString(): string } }>; publicKey?: { toString(): string } | null };

/** Injected wallet providers (Phantom, Solflare, Backpack). Read-only: we only ask for the public address. */
function findProvider(): Provider | null {
  const w = window as unknown as {
    phantom?: { solana?: Provider };
    solflare?: Provider;
    backpack?: Provider;
    solana?: Provider;
  };
  return w.phantom?.solana ?? w.solflare ?? w.backpack ?? w.solana ?? null;
}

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

  async function connect() {
    const p = findProvider();
    if (!p) {
      setError("No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or paste an address.");
      return;
    }
    try {
      const res = await p.connect();
      go((res?.publicKey ?? p.publicKey)!.toString());
    } catch {
      setError("The wallet didn't connect. You can paste your address instead.");
    }
  }

  return (
    <form id="money" onSubmit={onSubmit} className="mt-6">
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={connect} className="rounded-lg bg-accent px-6 py-3 font-semibold text-white hover:opacity-90">
          Connect wallet
        </button>
        <span className="self-center text-sm text-muted">or</span>
        <label htmlFor="money-wallet" className="sr-only">
          Wallet address
        </label>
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
          className="flex-1 rounded-lg border border-border bg-surface px-4 py-3 font-mono text-sm outline-none focus:border-accent"
        />
        <button type="submit" disabled={busy} className="rounded-lg border border-border px-5 py-3 font-semibold hover:border-accent disabled:opacity-60">
          {busy ? "Looking up…" : "Show me"}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
      <p className="mt-2 text-xs text-muted">
        Connecting only shares your public address. Raven Tracer never asks you to sign anything here.
      </p>
    </form>
  );
}
