import "server-only";
import type { TxInstruction } from "@/lib/bridges/detect";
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
  fee?: number;
  feePayer?: string;
  accountData?: {
    account: string;
    nativeBalanceChange: number;
    tokenBalanceChanges: {
      userAccount: string;
      mint: string;
      rawTokenAmount: { tokenAmount: string; decimals: number };
    }[];
  }[];
  nativeTransfers?: { fromUserAccount: string; toUserAccount: string; amount: number }[];
  tokenTransfers?: {
    fromUserAccount: string;
    toUserAccount: string;
    tokenAmount: number;
    mint: string;
    tokenStandard?: string;
  }[];
  /** Top-level instructions with their inner (CPI) instructions; used to spot bridge programs. */
  instructions?: TxInstruction[];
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

/** A fungible token balance from Helius DAS. */
export type TokenBalance = { mint: string; amount: number; symbol?: string; name?: string; image?: string };

/** SOL balance (lamports) and fungible token balances for `owner`, plus a count of NFTs held. */
export async function getWalletBalances(
  owner: string,
): Promise<{ lamports: number; tokens: TokenBalance[]; nftCount: number }> {
  const key = `assets:v1:${owner}`;
  const cached = await cacheGet<{ lamports: number; tokens: TokenBalance[]; nftCount: number }>(key);
  if (cached) return cached;

  const res = await fetch(`https://mainnet.helius-rpc.com/?api-key=${apiKey()}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "raventracer",
      method: "getAssetsByOwner",
      params: { ownerAddress: owner, page: 1, limit: 1000, options: { showFungible: true, showNativeBalance: true } },
    }),
  });
  if (!res.ok) throw new Error(`Helius ${res.status} for balances of ${owner}`);
  const body = (await res.json()) as {
    error?: { message: string };
    result?: {
      nativeBalance?: { lamports: number };
      items: {
        id: string;
        interface: string;
        token_info?: { balance?: number; decimals?: number; symbol?: string };
        content?: { metadata?: { name?: string; symbol?: string }; links?: { image?: string } };
      }[];
    };
  };
  if (!body.result) throw new Error(`Helius balances: ${body.error?.message ?? "no result"}`);

  const tokens: TokenBalance[] = [];
  let nftCount = 0;
  for (const it of body.result.items) {
    const ti = it.token_info;
    const fungible = (it.interface === "FungibleToken" || it.interface === "FungibleAsset") && ti && (ti.decimals ?? 0) > 0;
    if (!fungible) {
      nftCount++;
      continue;
    }
    if (!ti.balance) continue;
    tokens.push({
      mint: it.id,
      amount: ti.balance / 10 ** (ti.decimals ?? 0),
      symbol: it.content?.metadata?.symbol || ti.symbol,
      name: it.content?.metadata?.name,
      image: it.content?.links?.image,
    });
  }
  const result = { lamports: body.result.nativeBalance?.lamports ?? 0, tokens, nftCount };
  await cacheSet(key, result);
  return result;
}
