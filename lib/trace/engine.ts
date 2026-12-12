import "server-only";
import { bridgesInTx, netLoss, type BridgeExit } from "@/lib/bridges/detect";
import { resolveHandoff, type BridgeCache } from "@/lib/bridges";
import { cacheGet, cacheSet } from "@/lib/cache";
import { DeadlineError, getTransactionsSince, type HeliusTx } from "@/lib/helius";
import { lookupLabels, TERMINAL_LABELS } from "@/lib/labels";
import { bridgeOfProgram } from "@/lib/programs";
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

function isDustAmount(mint: string, amount: number): boolean {
  if (mint === SOL_MINT) return amount * 1e9 < TRACE_CONFIG.dust.solLamports;
  if (isStable(mint)) return amount < TRACE_CONFIG.dust.stableUnits;
  return amount <= TRACE_CONFIG.dust.otherTokenUnits;
}

function isDust(o: Outflow): boolean {
  return o.kind !== "NFT" && isDustAmount(o.mint, o.amount);
}

const bridgeCache: BridgeCache = {
  get: <T,>(key: string, ttlSeconds: number) => cacheGet<T>(key, ttlSeconds),
  set: cacheSet,
};

/** Runs at most `n` jobs at once; a finished job hands its slot straight to the next waiting one. */
function limiter(n: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async <T,>(fn: () => Promise<T>): Promise<T> => {
    if (active < n) active++;
    else await new Promise<void>((r) => queue.push(r));
    try {
      return await fn();
    } finally {
      const next = queue.shift();
      if (next) next();
      else active--;
    }
  };
}

const WSOL_MINT = "So11111111111111111111111111111111111111112";
/** SOL and wrapped SOL are the same money. */
const asset = (mint: string) => (mint === WSOL_MINT ? SOL_MINT : mint);

/**
 * Caps what `wallet` "sent" in one transaction at what it actually lost, per asset, from its net balance
 * changes. Flash loans (borrow, use, repay), pool deposits withdrawn in the same breath and other round
 * trips otherwise show as millions sent to a lending pool. Recipients that sent the same asset back in
 * this transaction are round-trip partners: the real loss goes to the other recipients first.
 * An asset the wallet didn't lose any of is dropped.
 */
function netOfReturns(wallet: string, tx: HeliusTx, out: Outflow[]): Outflow[] {
  if (out.length === 0 || !tx.accountData?.length) return out;
  const delta = new Map<string, number>();
  const add = (a: string, v: number) => delta.set(a, (delta.get(a) ?? 0) + v);
  for (const acc of tx.accountData) {
    if (acc.account === wallet) add(SOL_MINT, acc.nativeBalanceChange / 1e9);
    for (const t of acc.tokenBalanceChanges ?? []) {
      if (t.userAccount === wallet) add(asset(t.mint), Number(t.rawTokenAmount.tokenAmount) / 10 ** t.rawTokenAmount.decimals);
    }
  }
  if (tx.feePayer === wallet && tx.fee) add(SOL_MINT, tx.fee / 1e9);

  const returners = new Set<string>();
  for (const t of tx.nativeTransfers ?? []) if (t.toUserAccount === wallet) returners.add(`${SOL_MINT}|${t.fromUserAccount}`);
  for (const t of tx.tokenTransfers ?? []) if (t.toUserAccount === wallet) returners.add(`${asset(t.mint)}|${t.fromUserAccount}`);

  const kept: Outflow[] = [];
  const byAsset = new Map<string, Outflow[]>();
  for (const o of out) {
    if (o.kind === "NFT") kept.push(o);
    else byAsset.set(asset(o.mint), [...(byAsset.get(asset(o.mint)) ?? []), o]);
  }
  for (const [a, list] of byAsset) {
    const sent = list.reduce((s, o) => s + o.amount, 0);
    // Rounding slack: a plain transfer's balance change can differ from the amount by rent or decimals.
    let lost = Math.min(sent, Math.max(0, -(delta.get(a) ?? 0)));
    if (lost >= sent * 0.999) {
      kept.push(...list);
      continue;
    }
    if (lost <= 0) continue;
    const firstPass = list.filter((o) => !returners.has(`${a}|${o.to}`));
    const secondPass = list.filter((o) => returners.has(`${a}|${o.to}`));
    for (const group of [firstPass, secondPass]) {
      const total = group.reduce((s, o) => s + o.amount, 0);
      if (!total || lost <= 0) continue;
      const share = Math.min(1, lost / total);
      for (const o of group) kept.push({ ...o, amount: o.amount * share });
      lost -= total * share;
    }
  }
  return kept;
}

/**
 * Outgoing transfers from `wallet` at or after `after`. Swaps are skipped: value stays in the wallet.
 * A transaction that calls a bridge program and costs the wallet funds is a bridge exit instead: the
 * vault it paid into is not followed as a wallet.
 */
function extractOutflows(
  wallet: string,
  txs: HeliusTx[],
  after: number,
): { outflows: Outflow[]; swaps: number; marketplace: HeliusTx[]; exits: BridgeExit[] } {
  const outflows: Outflow[] = [];
  const marketplace: HeliusTx[] = [];
  const exits: BridgeExit[] = [];
  let swaps = 0;
  for (const tx of txs) {
    if (tx.transactionError || tx.timestamp < after) continue;
    // Before the swap check: a bridge deposit is often a swap too (SOL -> USDC -> bridge in one transaction).
    const via = bridgesInTx(tx, bridgeOfProgram);
    if (via.length) {
      const lost = netLoss(tx, wallet, isDustAmount);
      if (lost) {
        exits.push({ bridge: via[0], via, from: wallet, srcSignature: tx.signature, timestamp: tx.timestamp, ...lost });
        continue;
      }
      // The wallet lost nothing (e.g. it received bridged funds): handle the transaction as usual.
    }
    if (tx.type === "SWAP") {
      swaps++;
      continue;
    }
    if (isMarketplaceTx(tx)) {
      marketplace.push(tx);
      continue;
    }
    const txOut: Outflow[] = [];
    (tx.nativeTransfers ?? []).forEach((t, i) => {
      if (t.fromUserAccount !== wallet || !t.toUserAccount || t.toUserAccount === wallet) return;
      txOut.push({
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
      txOut.push({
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
    outflows.push(...netOfReturns(wallet, tx, txOut));
  }
  return { outflows, swaps, marketplace, exits };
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
  /** Bridge lookups start as soon as an exit is found and run alongside the Helius fetches. */
  const bridgeJobs: Promise<void>[] = [];
  const bridgeSlot = limiter(cfg.bridgeConcurrency);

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
      const { outflows, swaps, marketplace: market, exits } = extractOutflows(addr, txs, firstInflow.get(addr)!);
      for (const exit of exits) {
        bridgeJobs.push(
          bridgeSlot(async () => {
            const handoff = await resolveHandoff(exit, Math.min(Date.now() + cfg.bridgeResolveMs, deadline), bridgeCache);
            (node.bridgeOut ??= []).push(handoff);
          }),
        );
      }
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
      if (!followed && !node.isVictim) node.stop = exits.length ? "bridged" : "no_outflows";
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

  // resolveHandoff never throws and is bounded by the trace deadline.
  await Promise.all(bridgeJobs);
  let bridgeExits = 0;
  let bridgeResolved = 0;
  for (const n of nodes.values()) {
    n.bridgeOut?.sort((a, b) => a.timestamp - b.timestamp);
    for (const h of n.bridgeOut ?? []) {
      bridgeExits++;
      if (h.status !== "unresolved") bridgeResolved++;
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
    stats: { walletsVisited, truncated, dustSkipped, swapsSeen, fetchFailed, marketplaceSeen, bridgeExits, bridgeResolved },
    marketplace: marketplace.sort((a, b) => a.timestamp - b.timestamp),
    config: { maxHops: cfg.maxHops, maxWallets: cfg.maxWallets },
  };
}
