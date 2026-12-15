import Link from "next/link";
import { Address } from "@/components/Address";

/**
 * Ready-made wallets to try, so first-time visitors (and judges) don't need an address of their own.
 * These are ordinary public wallets picked for demonstration, not known victims or suspects.
 */
export function Examples({ children }: { children: React.ReactNode }) {
  return (
    // Both home page forms are the same height, so the examples dividers line up across the cards.
    <div className="pt-8">
      <div className="border-t border-border pt-5">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">Examples</p>
        <ul className="mt-2 space-y-1.5">{children}</ul>
      </div>
    </div>
  );
}

/** One example as a compact row: short address with a copy icon, an optional tag, and the link on the right. */
export function ExampleWallet({ address, href, label, tag }: { address: string; href: string; label: string; tag?: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm text-muted">
      <span className="flex min-w-0 items-center gap-1.5">
        <Address address={address} chars={4} copyIcon className="text-muted" />
        {tag && (
          <span className="whitespace-nowrap rounded border border-border px-1 py-px text-[10px] leading-4">{tag}</span>
        )}
      </span>
      <Link href={href} className="whitespace-nowrap font-medium text-accent hover:underline">
        {label} →
      </Link>
    </li>
  );
}
