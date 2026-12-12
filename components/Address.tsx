"use client";

import { useState } from "react";
import { shortAddress, solscanAccount } from "@/lib/solana";

/** A short address with a copy button. Links to Solscan unless `href` is given; `href={null}` means no link. */
export function Address({
  address,
  chars = 4,
  className,
  href,
}: {
  address: string;
  chars?: number;
  className?: string;
  href?: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const link = href === undefined ? solscanAccount(address) : href;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-sm ${className ?? ""}`}>
      {link ? (
        <a href={link} target="_blank" rel="noreferrer" className="hover:text-accent" title={address}>
          {shortAddress(address, chars)}
        </a>
      ) : (
        <span title={address}>{shortAddress(address, chars)}</span>
      )}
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
