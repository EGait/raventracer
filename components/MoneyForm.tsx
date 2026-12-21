"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FormNote } from "@/components/FormNote";
import { inputKind, track } from "@/lib/analytics";
import { useExampleFill } from "@/lib/exampleFill";
import { toWalletAddress } from "@/lib/walletInput";

export function MoneyForm() {
  const router = useRouter();
  const [wallet, setWallet] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pressed, setPressed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Clicking an example types it in here and presses the button, so visitors see how to use the form.
  useExampleFill("money", {
    input,
    setAddress: (v) => {
      setWallet(v);
      setError(null);
    },
    setPressed,
    go: (href) => {
      track("spending_start", { source: "example", input: "address" });
      setBusy(true);
      router.push(href);
    },
  });

  const go = (addr: string) => router.push(`/money/${addr}`);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await toWalletAddress(wallet);
    setBusy(false);
    if ("error" in r) {
      track("lookup_error", { form: "spending", reason: inputKind(wallet) === "sol_name" ? "name_not_found" : "invalid" });
      setError(r.error);
      return;
    }
    track("spending_start", { source: "form", input: inputKind(wallet) });
    go(r.address);
  }

  return (
    <form onSubmit={onSubmit} className="@container mt-8">
      <label htmlFor="money-wallet" className="mb-2 block text-sm font-semibold">
        Your wallet address
      </label>
      <input
        ref={input}
        id="money-wallet"
        value={wallet}
        onChange={(e) => {
          setWallet(e.target.value);
          setError(null);
        }}
        placeholder="Wallet address or name.sol"
        autoComplete="off"
        spellCheck={false}
        className="w-full rounded-lg border-2 border-muted/40 bg-background px-4 py-3 font-mono text-base outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30"
      />
      {error && <p className="mt-2 text-sm text-accent">{error}</p>}
      {/* Same shape as the trace form (button full width under the input, a note under it) so the two cards match. */}
      <button
        type="submit"
        disabled={busy}
        className={`mt-3 w-full rounded-lg bg-accent px-6 py-3 font-semibold text-white transition hover:opacity-90 disabled:opacity-60 ${
          pressed ? "scale-[0.98] opacity-90 ring-4 ring-accent/30" : ""
        }`}
      >
        {busy ? "Looking up…" : "Show me"}
      </button>
      <FormNote icon="shield">Read-only. No wallet connection, nothing to sign.</FormNote>
    </form>
  );
}
