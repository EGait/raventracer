import Link from "next/link";
import { Address } from "@/components/Address";

/**
 * A ready-made wallet to try, so first-time visitors (and judges) don't need an address of their own.
 * These are ordinary public wallets picked for demonstration, not known victims or suspects.
 */
export function ExampleWallet({ address, href, label }: { address: string; href: string; label: string }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
      <span>No wallet handy? Try an example:</span>
      <Address address={address} chars={6} className="text-foreground" />
      <Link href={href} className="font-medium text-accent hover:underline">
        {label} →
      </Link>
    </p>
  );
}
