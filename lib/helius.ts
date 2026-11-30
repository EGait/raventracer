import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache";
import { TRACE_CONFIG } from "@/lib/trace/config";

/** Subset of the Helius Enhanced Transactions shape we rely on. */
export type HeliusTx = {
  signature: string;
  timestamp: number;
  type: string;
  source: string;
  description?: string;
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

/** Thrown when a request can't finish before the trace's deadline. */
export class DeadlineError extends Error {
  constructor(address: string) {
    super(`Out of time fetching ${address}`);
    this.name = "DeadlineError";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Spaces requests out so parallel workers stay under the plan's rate limit. */
let nextSlot = 0;
async function pace(deadline: number, address: string) {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  if (now + wait >= deadline) throw new DeadlineError(address);
  nextSlot = Math.max(now, nextSlot) + TRACE_CONFIG.heliusMinIntervalMs;
  if (wait) await sleep(wait);
}

async function fetchPage(address: string, deadline: number, before?: string): Promise<HeliusTx[]> {
  const url = new URL(`${BASE}/addresses/${address}/transactions`);
  url.searchParams.set("api-key", apiKey());
  url.searchParams.set("limit", String(PAGE_SIZE));
  if (before) url.searchParams.set("before", before);

  for (let attempt = 0; attempt < 3; attempt++) {
    await pace(deadline, address);
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new DeadlineError(address);
    let res: Response;
    try {
      res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(Math.min(15_000, remaining)) });
    } catch (err) {
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
        throw new DeadlineError(address);
      }
      throw err;
    }
    if (res.ok) return (await res.json()) as HeliusTx[];
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const backoff = Math.min(retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt, 2_000);
      if (Date.now() + backoff >= deadline) throw new DeadlineError(address);
      await sleep(backoff);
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
  deadline: number,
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
    const batch = await fetchPage(address, deadline, before);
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
