import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache";
import { TRACE_CONFIG } from "@/lib/trace/config";

/** Subset of the Helius Enhanced Transactions shape we rely on. */
export type HeliusTx = {
  signature: string;
  timestamp: number;
  type: string;
  source: string;
  transactionError: unknown;
  nativeTransfers?: { fromUserAccount: string; toUserAccount: string; amount: number }[];
  tokenTransfers?: {
    fromUserAccount: string;
    toUserAccount: string;
    tokenAmount: number;
    mint: string;
    tokenStandard?: string;
  }[];
};

const BASE = "https://api.helius.xyz/v0";
const PAGE_SIZE = 100;

function apiKey(): string {
  const k = process.env.HELIUS_API_KEY;
  if (!k) throw new Error("HELIUS_API_KEY is not set");
  return k;
}

/** Spaces requests out so parallel workers stay under the plan's rate limit. */
let nextSlot = 0;
async function pace() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + TRACE_CONFIG.heliusMinIntervalMs;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

async function fetchPage(address: string, before?: string): Promise<HeliusTx[]> {
  const url = new URL(`${BASE}/addresses/${address}/transactions`);
  url.searchParams.set("api-key", apiKey());
  url.searchParams.set("limit", String(PAGE_SIZE));
  if (before) url.searchParams.set("before", before);

  for (let attempt = 0; attempt < 5; attempt++) {
    await pace();
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) return (await res.json()) as HeliusTx[];
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const backoff = retryAfter > 0 ? retryAfter * 1000 : 600 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, backoff));
      continue;
    }
    throw new Error(`Helius ${res.status} for ${address}`);
  }
  throw new Error(`Helius rate limited for ${address}`);
}

/**
 * Newest-first transactions for `address` back to `since` (unix seconds),
 * capped at `maxPages` pages. `full` is true when the cap cut history short.
 */
export async function getTransactionsSince(
  address: string,
  since: number,
  maxPages: number,
): Promise<{ txs: HeliusTx[]; full: boolean }> {
  // Bucket `since` to the hour so repeat traces share cache keys.
  const bucket = Math.floor(since / 3600) * 3600;
  const key = `txs:v1:${address}:${bucket}:${maxPages}`;
  const cached = await cacheGet<{ txs: HeliusTx[]; full: boolean }>(key);
  if (cached) return cached;

  const txs: HeliusTx[] = [];
  let before: string | undefined;
  let full = false;
  for (let page = 0; page < maxPages; page++) {
    const batch = await fetchPage(address, before);
    const inWindow = batch.filter((t) => t.timestamp >= bucket);
    txs.push(...inWindow);
    if (batch.length < PAGE_SIZE || inWindow.length < batch.length) break;
    before = batch[batch.length - 1].signature;
    if (page === maxPages - 1) full = true;
  }

  const result = { txs, full };
  await cacheSet(key, result);
  return result;
}
