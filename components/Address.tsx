"use client";

import { useState } from "react";
import { shortAddress, solscanAccount } from "@/lib/solana";

/** A short address with a copy button. Links to Solscan unless `href` is given; `href={null}` means no link. */
export function Address({
  address,
  chars = 4,
  className,
  href,
  copyIcon = false,
}: {
  address: string;
  chars?: number;
  className?: string;
  href?: string | null;
  /** Show a small copy icon (a check once copied) in place of the "copy" text button. */
  copyIcon?: boolean;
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
        aria-label={copied ? "Copied" : `Copy ${address}`}
        title={copyIcon ? (copied ? "Copied" : "Copy address") : undefined}
      >
        {copyIcon ? (
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            {copied ? (
              <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <>
                <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
                <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
              </>
            )}
          </svg>
        ) : copied ? (
          "copied"
        ) : (
          "copy"
        )}
      </button>
    </span>
  );
}
