import { obj, str } from "../bridges/http.ts";
import type { EvmCache } from "./source.ts";
import type { EvmLabel } from "./types.ts";

/**
 * Names for Ethereum addresses from Blockscout's public metadata service (keyless, many addresses per call),
 * and whether each one is a smart contract (eth_getCode on a public RPC).
 *
 * Exchange wallets carry a generic "exchange", "hot-wallet" or "deposit-address" tag; DEX routers carry
 * "exchange" too, so anything also tagged as a router, token contract, DeFi or DEX counts as a protocol.
 */
const METADATA = "https://metadata.services.blockscout.com/api/v1/metadata";
const RPC = "https://ethereum-rpc.publicnode.com";
const EXCHANGE = new Set(["exchange", "hot-wallet", "deposit-address"]);
const NOT_EXCHANGE = new Set(["router", "token-contract", "defi", "dex", "aggregator"]);
const LABEL_TTL_S = 86_400;
const CHUNK = 20;

type Tag = { slug: string; name: string; tagType: string };

async function fetchJson(url: string, deadline: number, init?: RequestInit): Promise<unknown> {
  const remaining = deadline - Date.now();
  if (remaining <= 250) return null;
  try {
    const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(Math.min(6_000, remaining)) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function classify(tags: Tag[], isContract: boolean | undefined): EvmLabel | undefined {
  const generic = new Set(tags.filter((t) => t.tagType === "generic").map((t) => t.slug));
  const name = tags.find((t) => t.tagType === "name")?.name ?? tags.find((t) => t.tagType === "protocol")?.name;
  const exchange = [...generic].some((g) => EXCHANGE.has(g)) && ![...generic].some((g) => NOT_EXCHANGE.has(g));
  if (name) return { name, kind: exchange ? "exchange" : isContract ? "contract" : "protocol", source: "Blockscout" };
  if (isContract) return { name: "Smart contract", kind: "contract", source: "onchain" };
  return undefined;
}

/** Labels for `addresses` (lowercase). Unknown wallets are simply missing from the map. */
export async function labelAddresses(addresses: string[], deadline: number, cache?: EvmCache): Promise<Map<string, EvmLabel>> {
  const out = new Map<string, EvmLabel>();
  const todo: string[] = [];
  for (const a of addresses) {
    const hit = await cache?.get<{ l: EvmLabel | null }>(`evm:label:v1:1:${a}`, LABEL_TTL_S).catch(() => null);
    if (hit) {
      if (hit.l) out.set(a, hit.l);
    } else todo.push(a);
  }
  for (let i = 0; i < todo.length; i += CHUNK) {
    const batch = todo.slice(i, i + CHUNK);
    const [meta, codes] = await Promise.all([
      fetchJson(`${METADATA}?addresses=${batch.join(",")}&chainId=1`, deadline),
      fetchJson(RPC, deadline, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(batch.map((a, id) => ({ jsonrpc: "2.0", id, method: "eth_getCode", params: [a, "latest"] }))),
      }),
    ]);
    const byAddr = new Map<string, Tag[]>();
    for (const [a, v] of Object.entries(obj(obj(meta)?.addresses) ?? {})) {
      const tags = obj(v)?.tags;
      byAddr.set(a.toLowerCase(), Array.isArray(tags) ? (tags as Tag[]) : []);
    }
    const code = new Map<number, string>();
    for (const r of Array.isArray(codes) ? codes : []) {
      const o = obj(r);
      const c = str(o?.result);
      if (typeof o?.id === "number" && c) code.set(o.id, c);
    }
    batch.forEach((a, id) => {
      const c = code.get(id);
      // "0x" is a plain wallet; 0xef0100… is a wallet delegating through EIP-7702, still a wallet.
      const isContract = c === undefined ? undefined : c !== "0x" && !c.startsWith("0xef0100");
      const label = classify(byAddr.get(a) ?? [], isContract);
      if (label) out.set(a, label);
      // Only cache when both lookups answered, so a failed call is retried next time.
      if (meta && codes) void cache?.set(`evm:label:v1:1:${a}`, { l: label ?? null }).catch(() => undefined);
    });
  }
  return out;
}
