import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache";
import { isSolanaAddress } from "@/lib/solana";

/** A .sol name the way people type it: letters, digits, dashes and dots for subdomains, then ".sol". */
const SOL_NAME = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.sol$/;

export function isSolName(s: string): boolean {
  return SOL_NAME.test(s.trim().toLowerCase());
}

/**
 * Resolves a .sol name (Solana Name Service) to the wallet that owns it, through SNS's public SDK proxy.
 * Cached for an hour: names can be sold or transferred, so the answer isn't kept for good.
 */
export async function resolveSolName(input: string): Promise<string | null> {
  const name = input.trim().toLowerCase();
  if (!isSolName(name)) return null;
  const key = `sns:v1:${name}`;
  const hit = await cacheGet<{ owner: string | null }>(key, 3600);
  if (hit) return hit.owner;
  try {
    const res = await fetch(`https://sdk-proxy.sns.id/resolve/${encodeURIComponent(name.slice(0, -4))}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { s?: string; result?: string };
    const owner = body.s === "ok" && body.result && isSolanaAddress(body.result) ? body.result : null;
    // "Domain not found" is a real answer worth caching; network failures are not.
    if (owner || body.s === "error") await cacheSet(key, { owner });
    return owner;
  } catch {
    return null;
  }
}
