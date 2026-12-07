import "server-only";
import { DeadlineError, getTransactionsSince, type HeliusTx } from "@/lib/helius";
import { lookupLabels, TERMINAL_LABELS } from "@/lib/labels";
import { isStable, SOL_MINT } from "@/lib/tokens";
import { TRACE_CONFIG } from "./config";
import { applyRules } from "./rules";
import type { TraceEdge, TraceNode, TraceResult, TransferKind } from "./types";

type Outflow = Omit<TraceEdge, "hop">;

const NFT_STANDARDS = new Set(["NonFungible", "ProgrammableNonFungible", "NonFungibleEdition"]);

/** Marketplace activity (sales, listings, bids). The counterparty paid or it's escrow, so it's not followed. */
function isMarketplaceTx(tx: HeliusTx): boolean {
  return tx.type.startsWith("NFT_") && tx.type !== "NFT_MINT";
}

function isNft(standard: string | undefined, amount: number): boolean {
  if (standard && NFT_STANDARDS.has(standard)) return true;
  // Helius often reports older NFTs as UnknownStandard; a single whole unit is almost always an NFT.
  return (!standard || standard === "UnknownStandard") && amount === 1;
}

function isDust(o: Outflow): boolean {
  if (o.kind === "NFT") return false;
  if (o.mint === SOL_MINT) return o.amount * 1e9 < TRACE_CONFIG.dust.solLamports;
  if (isStable(o.mint)) return o.amount < TRACE_CONFIG.dust.stableUnits;
  return o.amount <= TRACE_CONFIG.dust.otherTokenUnits;
}

/** Outgoing transfers from `wallet` at or after `after`. Swaps are skipped: value stays in the wallet. */
function extractOutflows(
  wallet: string,
  txs: HeliusTx[],
  after: number,
): { outflows: Outflow[]; swaps: number; marketplace: HeliusTx[] } {
  const outflows: Outflow[] = [];
  const marketplace: HeliusTx[] = [];
  let swaps = 0;
  for (const tx of txs) {
    if (tx.transactionError || tx.timestamp < after) continue;
    if (tx.type === "SWAP") {
      swaps++;
      continue;
    }
    if (isMarketplaceTx(tx)) {
      marketplace.push(tx);
      continue;
    }
    (tx.nativeTransfers ?? []).forEach((t, i) => {
      if (t.fromUserAccount !== wallet || !t.toUserAccount || t.toUserAccount === wallet) return;
      outflows.push({
        id: `${tx.signature}:n${i}`,
        from: wallet,
        to: t.toUserAccount,
        kind: "SOL",
        mint: SOL_MINT,
        amount: t.amount / 1e9,
        timestamp: tx.timestamp,
        signature: tx.signature,
      });
    });
    (tx.tokenTransfers ?? []).forEach((t, i) => {
      if (t.fromUserAccount !== wallet || !t.toUserAccount || t.toUserAccount === wallet) return;
      const kind: TransferKind = isNft(t.tokenStandard, t.tokenAmount) ? "NFT" : "SPL";
      outflows.push({
        id: `${tx.signature}:t${i}`,
        from: wallet,
        to: t.toUserAccount,
        kind,
        mint: t.mint,
        amount: t.tokenAmount,
        timestamp: tx.timestamp,
        signature: tx.signature,
      });
    });
  }
  return { outflows, swaps, marketplace };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

export async function runTrace(victim: string, since?: number): Promise<TraceResult> {
  const cfg = TRACE_CONFIG;
  const start = since ?? Math.floor(Date.now() / 1000) - cfg.defaultLookbackDays * 86400;

  const startedAt = Date.now();
  const deadline = startedAt + cfg.timeBudgetMs;
  const overBudget = () => Date.now() >= deadline;
  const nodes = new Map<string, TraceNode>();
  const edges: TraceEdge[] = [];
  /** earliest time traced funds reached each wallet; only later outflows are followed */
  const firstInflow = new Map<string, number>([[victim, start]]);
  let walletsVisited = 0;
  let truncated = false;
  let dustSkipped = 0;
  let swapsSeen = 0;
  let fetchFailed = 0;
  let marketplaceSeen = 0;
  const marketplace: TraceResult["marketplace"] = [];

  nodes.set(victim, { address: victim, hop: 0, isVictim: true, received: {} });
  let frontier = [victim];

  for (let hop = 0; hop <= cfg.maxHops && frontier.length; hop++) {
    // Label lookup for this level (victim is never short-circuited).
    const labels = await lookupLabels(frontier);
    const toFetch: string[] = [];
    for (const addr of frontier) {
      const node = nodes.get(addr)!;
      const label = labels.get(addr);
      if (label) node.label = label;
      if (!node.isVictim && label && TERMINAL_LABELS.includes(label.labelType)) {
        node.stop = "labeled";
      } else if (!node.isVictim && label?.origin === "program") {
        node.stop = "program";
      } else if (hop === cfg.maxHops) {
        node.stop = "hop_limit";
      } else if (walletsVisited + toFetch.length >= cfg.maxWallets) {
        node.stop = "wallet_cap";
        truncated = true;
      } else {
        toFetch.push(addr);
      }
    }

    const results = await mapLimit(toFetch, cfg.concurrency, async (addr) => {
      if (addr !== victim && overBudget()) return { addr, txs: [], full: false, ok: false as const, skipped: true };
      try {
        const { txs, full } = await getTransactionsSince(
          addr,
          firstInflow.get(addr)!,
          addr === victim ? cfg.maxPagesVictim : cfg.maxPagesPerWallet,
          deadline,
        );
        return { addr, txs, full, ok: true as const, skipped: false };
      } catch (err) {
        // The victim is the whole point of the trace; anyone else can degrade gracefully.
        if (addr === victim) throw err;
        if (err instanceof DeadlineError) return { addr, txs: [], full: false, ok: false as const, skipped: true };
        console.error("helius fetch failed", addr, err);
        return { addr, txs: [], full: false, ok: false as const, skipped: false };
      }
    });
    walletsVisited += toFetch.length;

    const next = new Set<string>();
    for (const { addr, txs, full, ok, skipped } of results) {
      const node = nodes.get(addr)!;
      if (skipped) {
        node.stop = "wallet_cap";
        truncated = true;
        continue;
      }
      if (!ok) {
        node.stop = "fetch_failed";
        fetchFailed++;
        continue;
      }
      if (!node.isVictim && full && txs.length >= cfg.busyWalletTxThreshold) {
        node.stop = "busy_wallet";
        continue;
      }
      const { outflows, swaps, marketplace: market } = extractOutflows(addr, txs, firstInflow.get(addr)!);
      swapsSeen += swaps;
      marketplaceSeen += market.length;
      if (node.isVictim) {
        for (const tx of market) {
          marketplace.push({
            signature: tx.signature,
            timestamp: tx.timestamp,
            type: tx.type,
            source: tx.source,
            description: tx.description ?? "",
          });
        }
      }

      let followed = 0;
      for (const o of outflows) {
        if (isDust(o)) {
          dustSkipped++;
          continue;
        }
        followed++;
        edges.push({ ...o, hop: hop + 1 });
        let child = nodes.get(o.to);
        if (!child) {
          child = { address: o.to, hop: hop + 1, received: {} };
          nodes.set(o.to, child);
          next.add(o.to);
        }
        child.received[o.mint] = (child.received[o.mint] ?? 0) + o.amount;
        const prev = firstInflow.get(o.to);
        if (prev === undefined || o.timestamp < prev) firstInflow.set(o.to, o.timestamp);
      }
      if (!followed && !node.isVictim) node.stop = "no_outflows";
    }
    frontier = [...next];
  }

  // Wallets discovered at the last level but never processed.
  for (const addr of frontier) {
    const n = nodes.get(addr)!;
    if (!n.stop) {
      n.stop = "wallet_cap";
      truncated = true;
    }
  }

  edges.sort((a, b) => a.timestamp - b.timestamp);
  applyRules(nodes, edges);
  const allNodes = [...nodes.values()];
  return {
    victim,
    since: start,
    generatedAt: Math.floor(Date.now() / 1000),
    nodes: allNodes,
    edges,
    endpoints: allNodes.filter((n) => !n.isVictim && n.stop),
    stats: { walletsVisited, truncated, dustSkipped, swapsSeen, fetchFailed, marketplaceSeen },
    marketplace: marketplace.sort((a, b) => a.timestamp - b.timestamp),
    config: { maxHops: cfg.maxHops, maxWallets: cfg.maxWallets },
  };
}
