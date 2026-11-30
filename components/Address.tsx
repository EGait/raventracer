"use client";

import { useState } from "react";
import { shortAddress, solscanAccount } from "@/lib/solana";

export function Address({ address, chars = 4, className }: { address: string; chars?: number; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-sm ${className ?? ""}`}>
      <a href={solscanAccount(address)} target="_blank" rel="noreferrer" className="hover:text-accent" title={address}>
        {shortAddress(address, chars)}
      </a>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard.writeText(address).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          });
        }}
        className="rounded px-1 text-xs text-muted hover:text-foreground"
        aria-label={`Copy ${address}`}
      >
        {copied ? "copied" : "copy"}
      </button>
    </span>
  );
}
