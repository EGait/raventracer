import { labelAddresses } from "./labels.ts";
import { arrival, blockAt, outflows, type EvmCache } from "./source.ts";
import type { EvmLabel, EvmNode, EvmToken, EvmTrace, EvmTransfer } from "./types.ts";

/** Where a bridge delivered funds on Ethereum, as the Solana trace found it. */
export type EvmStart = {
  /** Lowercase 0x address the bridge paid out to. */
  address: string;
  /** The bridge's destination transaction, when known: it says exactly which token arrived, and when. */
  txHash?: string;
  /** Unix time of the Solana bridge transaction (used when there's no destination transaction). */
  since: number;
  sourceSignature: string;
};

export const EVM_CONFIG = {
  maxHops: 3,
  maxWallets: 20,
  /** Ether transfers below this aren't followed (mostly gas money). */
  dustEth: 0.001,
} as const;

/**
 * Follows bridged funds on Ethereum the same way the Solana trace does, but only in the token(s) the bridge
 * delivered: look-alike tokens and unrelated airdrops are never followed. Stops at exchanges (Blockscout
 * name tags), smart contracts, busy addresses, and the hop / wallet limits. Never throws for a single
 * address; branches that run out of time are marked "wallet_cap".
 */
export async function traceEvm(start: EvmStart, deadline: number, cache?: EvmCache): Promise<EvmTrace> {
  const cfg = EVM_CONFIG;
  const startAddr = start.address.toLowerCase();
  const sources = new Set<string>();
  const nodes = new Map<string, EvmNode>([[startAddr, { address: startAddr, hop: 0, received: {} }]]);
  const edges: EvmTransfer[] = [];
  const symbols = new Map<EvmToken, string>();
  let walletsVisited = 0;
  let fetchFailed = 0;
  let truncated = false;

  // What arrived, and from which block to read.
  let follow: Set<EvmToken> | null = null;
  let startBlock: number | null = null;
  if (start.txHash) {
    const got = await arrival(start.txHash, startAddr, deadline, cache);
    if (got) {
      follow = new Set(got.tokens);
      startBlock = got.block;
      sources.add(got.source);
    }
  }
  startBlock ??= await blockAt(start.since, deadline, cache);
  /** Per address: which tokens to follow, and from which block. */
  const followOf = new Map<string, { tokens: Set<EvmToken> | null; block: number }>();
  if (startBlock !== null) followOf.set(startAddr, { tokens: follow, block: startBlock });
  else nodes.get(startAddr)!.stop = "fetch_failed";

  let frontier = startBlock !== null ? [startAddr] : [];
  for (let hop = 0; hop <= cfg.maxHops && frontier.length; hop++) {
    const labels: Map<string, EvmLabel> = await labelAddresses(frontier, deadline, cache);
    const toFetch: string[] = [];
    for (const a of frontier) {
      const n = nodes.get(a)!;
      const label = labels.get(a);
      if (label) n.label = label;
      if (label?.kind === "exchange") n.stop = "labeled";
      else if (label?.kind === "contract") n.stop = "contract";
      else if (hop === cfg.maxHops) n.stop = "hop_limit";
      else if (walletsVisited + toFetch.length >= cfg.maxWallets) {
        n.stop = "wallet_cap";
        truncated = true;
      } else toFetch.push(a);
    }

    const next = new Set<string>();
    // One address at a time: the keyless source allows only a couple of requests a second.
    for (const a of toFetch) {
      const n = nodes.get(a)!;
      const f = followOf.get(a)!;
      if (Date.now() >= deadline) {
        n.stop = "wallet_cap";
        truncated = true;
        continue;
      }
      walletsVisited++;
      const res = await outflows(a, f.block, f.tokens, deadline, cache);
      if (!res) {
        n.stop = Date.now() >= deadline ? "wallet_cap" : "fetch_failed";
        if (n.stop === "fetch_failed") fetchFailed++;
        else truncated = true;
        continue;
      }
      res.sources.forEach((s) => sources.add(s));
      if (hop > 0 && res.full) {
        n.stop = "busy_wallet";
        continue;
      }
      let followed = 0;
      for (const t of res.transfers) {
        if (t.token === "ETH" && t.amount < cfg.dustEth) continue;
        followed++;
        symbols.set(t.token, t.symbol);
        edges.push({ ...t, hop: hop + 1 });
        let child = nodes.get(t.to);
        if (!child) {
          child = { address: t.to, hop: hop + 1, received: {} };
          nodes.set(t.to, child);
          next.add(t.to);
        }
        child.received[t.token] = (child.received[t.token] ?? 0) + t.amount;
        const cf = followOf.get(t.to);
        if (!cf) followOf.set(t.to, { tokens: new Set([t.token]), block: t.block });
        else {
          cf.tokens?.add(t.token);
          cf.block = Math.min(cf.block, t.block);
        }
      }
      if (!followed) n.stop = "no_outflows";
    }
    frontier = [...next];
  }
  for (const a of frontier) {
    const n = nodes.get(a)!;
    if (!n.stop) {
      n.stop = "wallet_cap";
      truncated = true;
    }
  }

  edges.sort((a, b) => a.block - b.block);
  const all = [...nodes.values()];
  const followed = follow ? [...follow] : [...symbols.keys()];
  return {
    chain: "Ethereum",
    chainId: 1,
    start: startAddr,
    sourceSignature: start.sourceSignature,
    followed: followed.map((token) => ({ token, symbol: token === "ETH" ? "ETH" : (symbols.get(token) ?? "token") })),
    nodes: all,
    edges,
    endpoints: all.filter((n) => n.stop),
    stats: { walletsVisited, truncated, fetchFailed },
    sources: [...sources],
    config: { maxHops: cfg.maxHops, maxWallets: cfg.maxWallets },
  };
}
