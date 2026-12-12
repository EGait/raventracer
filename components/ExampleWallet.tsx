import Link from "next/link";
import { Address } from "@/components/Address";

/**
 * A ready-made wallet to try, so first-time visitors (and judges) don't need an address of their own.
 * These are ordinary public wallets picked for demonstration, not known victims or suspects.
 */
export function ExampleWallet({
  address,
  href,
  label,
  intro = "No wallet handy? Try an example:",
  className = "mt-3",
}: {
  address: string;
  href: string;
  label: string;
  intro?: string;
  className?: string;
}) {
  return (
    <p className={`${className} flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted`}>
      <span>{intro}</span>
      <Address address={address} chars={6} className="text-foreground" />
      <Link href={href} className="font-medium text-accent hover:underline">
        {label} →
      </Link>
    </p>
  );
}
