import { getJson, obj, str } from "../bridges/http.ts";
import type { EvmToken, EvmTransfer } from "./types.ts";

/**
 * Ethereum history in the Etherscan-compatible format. Etherscan API V2 first when ETHERSCAN_API_KEY is set
 * (free plan covers Ethereum; its limit is per key, so it isn't shared with other sites on the same server
 * IP), then Routescan, keyless (2 requests/s, 10,000/day per IP,
 * https://docs.routescan.io/plans-and-limits/rate-limits). Blockscout's keyless lists returned errors in
 * testing (Dec 2026), so it's used only for name tags (labels.ts).
 */
const ROUTESCAN = "https://api.routescan.io/v2/network/mainnet/evm/1/etherscan/api";
const ETHERSCAN_V2 = "https://api.etherscan.io/v2/api?chainid=1";

export type EvmCache = {
  get<T>(key: string, ttlSeconds: number): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
};

const CACHE_TTL_S = 600;
const PAGE = 100;
const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

/** Query every source in turn. Null when none answered. */
async function query(
  params: Record<string, string>,
  deadline: number,
  cache?: EvmCache,
): Promise<{ result: unknown; source: string } | null> {
  const qs = new URLSearchParams(params).toString();
  const key = `evm:v1:1:${qs}`;
  const hit = await cache?.get<{ result: unknown; source: string }>(key, CACHE_TTL_S).catch(() => null);
  if (hit) return hit;

  const sources: { name: string; url: string; gap: number }[] = [];
  const apiKey = process.env.ETHERSCAN_API_KEY;
  if (apiKey) sources.push({ name: "Etherscan", url: `${ETHERSCAN_V2}&${qs}&apikey=${apiKey}`, gap: 400 });
  sources.push({ name: "Routescan", url: `${ROUTESCAN}?${qs}`, gap: 600 });
  for (const s of sources) {
    const r = await getJson(s.url, deadline, { minGapMs: s.gap });
    const b = r?.status === 200 ? obj(r.body) : undefined;
    if (!b) continue;
    let out: { result: unknown; source: string } | null = null;
    if (params.module === "proxy") {
      if ("result" in b && !b.error) out = { result: b.result, source: s.name };
    } else if (b.status === "1") {
      out = { result: b.result, source: s.name };
    } else if (str(b.message)?.startsWith("No transactions found") || str(b.message)?.startsWith("No records found")) {
      out = { result: [], source: s.name };
    }
    if (out) {
      await cache?.set(key, out).catch(() => undefined);
      return out;
    }
  }
  return null;
}

const lower = (v: unknown) => (str(v) ?? "").toLowerCase();
const padded = (address: string) => `0x${address.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;

/**
 * What the bridge's destination transaction delivered to `to`: its block, and the tokens received
 * (from ERC-20 Transfer logs). No token logs means ether, which arrives as an internal transfer.
 */
export async function arrival(
  txHash: string,
  to: string,
  deadline: number,
  cache?: EvmCache,
): Promise<{ block: number; tokens: EvmToken[]; source: string } | null> {
  const r = await query({ module: "proxy", action: "eth_getTransactionReceipt", txhash: txHash }, deadline, cache);
  const receipt = obj(r?.result);
  const block = Number.parseInt(str(receipt?.blockNumber) ?? "", 16);
  if (!r || !receipt || !Number.isFinite(block)) return null;
  const logs = Array.isArray(receipt.logs) ? receipt.logs.map(obj) : [];
  const tokens = new Set<EvmToken>();
  for (const log of logs) {
    const topics = Array.isArray(log?.topics) ? log.topics.map(lower) : [];
    if (topics[0] === TRANSFER_TOPIC && topics[2] === padded(to)) tokens.add(lower(log?.address));
  }
  return { block, tokens: tokens.size ? [...tokens] : ["ETH"], source: r.source };
}

/** The block at or before a unix time. */
export async function blockAt(timestamp: number, deadline: number, cache?: EvmCache): Promise<number | null> {
  const r = await query(
    { module: "block", action: "getblocknobytime", timestamp: String(timestamp), closest: "before" },
    deadline,
    cache,
  );
  const n = Number(r?.result);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Transfers out of `address` from `startBlock` on, oldest first, of the followed tokens only
 * (`follow` null = everything). Fake look-alike tokens never match a followed contract address.
 * `full` means a list hit its page size: a busy address. Null when no source answered.
 */
export async function outflows(
  address: string,
  startBlock: number,
  follow: Set<EvmToken> | null,
  deadline: number,
  cache?: EvmCache,
): Promise<{ transfers: Omit<EvmTransfer, "hop">[]; full: boolean; sources: string[] } | null> {
  const me = address.toLowerCase();
  const wantTokens = !follow || [...follow].some((t) => t !== "ETH");
  const wantEth = !follow || follow.has("ETH");
  const base = { module: "account", address: me, startblock: String(startBlock), endblock: "999999999", page: "1", offset: String(PAGE), sort: "asc" };
  const transfers: Omit<EvmTransfer, "hop">[] = [];
  const sources: string[] = [];
  let full = false;

  if (wantTokens) {
    const r = await query({ ...base, action: "tokentx" }, deadline, cache);
    if (!r || !Array.isArray(r.result)) return null;
    sources.push(r.source);
    full ||= r.result.length >= PAGE;
    for (const row of r.result.map(obj)) {
      const token = lower(row?.contractAddress);
      const decimals = Number(row?.tokenDecimal);
      const raw = Number(row?.value);
      if (lower(row?.from) !== me || !lower(row?.to) || lower(row?.to) === me) continue;
      if (follow && !follow.has(token)) continue;
      if (!(raw > 0) || !Number.isFinite(decimals)) continue;
      transfers.push({
        id: `${lower(row?.hash)}:${token}:${lower(row?.to)}:${transfers.length}`,
        from: me,
        to: lower(row?.to),
        token,
        symbol: str(row?.tokenSymbol) ?? "token",
        amount: raw / 10 ** decimals,
        timestamp: Number(row?.timeStamp),
        block: Number(row?.blockNumber),
        hash: lower(row?.hash),
      });
    }
  }
  if (wantEth) {
    const r = await query({ ...base, action: "txlist" }, deadline, cache);
    if (!r || !Array.isArray(r.result)) return null;
    sources.push(r.source);
    full ||= r.result.length >= PAGE;
    for (const row of r.result.map(obj)) {
      const raw = Number(row?.value);
      if (lower(row?.from) !== me || !lower(row?.to) || lower(row?.to) === me) continue;
      if (!(raw > 0) || str(row?.isError) === "1") continue;
      transfers.push({
        id: `${lower(row?.hash)}:ETH:${lower(row?.to)}`,
        from: me,
        to: lower(row?.to),
        token: "ETH",
        symbol: "ETH",
        amount: raw / 1e18,
        timestamp: Number(row?.timeStamp),
        block: Number(row?.blockNumber),
        hash: lower(row?.hash),
      });
    }
  }
  transfers.sort((a, b) => a.block - b.block);
  return { transfers, full, sources: [...new Set(sources)] };
}
