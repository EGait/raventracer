import "server-only";
import { getSolanaTokens, getSolHourlyPrices, getSolPrice, priceAt, type TokenInfo } from "@/lib/coingecko";
import { getTransactionsSince, getWalletBalances, type HeliusTx } from "@/lib/helius";
import { lookupLabels } from "@/lib/labels";
import { isStable, knownSymbol, SOL_MINT, tokenSymbol } from "@/lib/tokens";
import { MONEY_CONFIG } from "./config";
import {
  CATEGORIES,
  type CategoryId,
  type Holding,
  type MoneyResult,
  type Recipient,
  type SpendItem,
  type TokenSpend,
} from "./types";

const WSOL = "So11111111111111111111111111111111111111112";
/** Rent for opening a token account, about 0.00204 SOL. Ignored when it rides along with a real payment. */
const RENT_SOL = 0.0025;

type Delta = { mint: string; amount: number; nft: boolean };

/** The wallet's net change per asset in one transaction, with the network fee split out. */
function netChanges(wallet: string, tx: HeliusTx): { deltas: Delta[]; feeSol: number } {
  const feeSol = tx.feePayer === wallet ? (tx.fee ?? 0) / 1e9 : 0;
  let sol = 0;
  const tokens = new Map<string, { amount: number; decimals: number }>();
  for (const a of tx.accountData ?? []) {
    if (a.account === wallet) sol += a.nativeBalanceChange / 1e9;
    for (const c of a.tokenBalanceChanges) {
      if (c.userAccount !== wallet) continue;
      const amt = Number(c.rawTokenAmount.tokenAmount) / 10 ** c.rawTokenAmount.decimals;
      if (c.mint === WSOL) {
        sol += amt;
        continue;
      }
      const t = tokens.get(c.mint) ?? { amount: 0, decimals: c.rawTokenAmount.decimals };
      t.amount += amt;
      tokens.set(c.mint, t);
    }
  }
  sol += feeSol; // nativeBalanceChange already includes the fee; count it separately
  const deltas: Delta[] = [];
  if (Math.abs(sol) > 1e-9) deltas.push({ mint: SOL_MINT, amount: sol, nft: false });
  for (const [mint, t] of tokens) {
    if (Math.abs(t.amount) > 0) deltas.push({ mint, amount: t.amount, nft: t.decimals === 0 && Math.abs(t.amount) === 1 });
  }
  return { deltas, feeSol };
}

const isCash = (mint: string) => mint === SOL_MINT || isStable(mint);
const DEFI = /STAKE|DEPOSIT|LIQUIDITY|LEND|LOAN|BORROW|FARM/;
const NFT_SOURCES = new Set(["MAGIC_EDEN", "TENSOR", "HYPERSPACE", "SOLANART", "FORM_FUNCTION", "EXCHANGE_ART"]);

function biggestRecipient(wallet: string, tx: HeliusTx): string | null {
  const totals = new Map<string, number>();
  for (const t of tx.nativeTransfers ?? []) {
    if (t.fromUserAccount === wallet && t.toUserAccount && t.toUserAccount !== wallet) {
      totals.set(t.toUserAccount, (totals.get(t.toUserAccount) ?? 0) + t.amount / 1e9);
    }
  }
  for (const t of tx.tokenTransfers ?? []) {
    if (t.fromUserAccount === wallet && t.toUserAccount && t.toUserAccount !== wallet) {
      // Compare token transfers by count only; any token transfer outranks rent-sized SOL.
      totals.set(t.toUserAccount, (totals.get(t.toUserAccount) ?? 0) + 1);
    }
  }
  let best: string | null = null;
  let bestAmt = 0;
  for (const [addr, amt] of totals) {
    if (amt > bestAmt) {
      best = addr;
      bestAmt = amt;
    }
  }
  return best;
}

const dayKey = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);

export async function runMoney(wallet: string, days: number): Promise<MoneyResult> {
  const now = Math.floor(Date.now() / 1000);
  const since = now - days * 86_400;
  const deadline = Date.now() + MONEY_CONFIG.timeBudgetMs;

  const [history, balances, solSeries, solNow] = await Promise.all([
    getTransactionsSince(wallet, since, MONEY_CONFIG.maxPages, deadline),
    getWalletBalances(wallet),
    getSolHourlyPrices(days),
    getSolPrice(),
  ]);

  const parsed = history.txs
    .filter((tx) => !tx.transactionError)
    .map((tx) => ({ tx, ...netChanges(wallet, tx) }));

  // Price traded tokens first (they drive the spending view), then holdings, up to the cap.
  const traded = new Set<string>();
  for (const p of parsed) for (const d of p.deltas) if (!isCash(d.mint) && !d.nft) traded.add(d.mint);
  const held = balances.tokens.filter((t) => !isStable(t.mint)).map((t) => t.mint);
  const toPrice = [...new Set([...traded, ...held])].slice(0, MONEY_CONFIG.maxPricedTokens);
  const info = toPrice.length ? await getSolanaTokens(toPrice) : new Map<string, TokenInfo>();

  const heldMints = new Map(balances.tokens.map((t) => [t.mint, t]));
  const name = (mint: string) => {
    if (mint === SOL_MINT) return { symbol: "SOL", name: "Solana", image: null };
    const i = info.get(mint);
    const h = heldMints.get(mint);
    const sym = knownSymbol(mint) || i?.symbol || h?.symbol || tokenSymbol(mint);
    return { symbol: sym, name: i?.name || h?.name || sym, image: i?.imageUrl ?? null };
  };

  /** USD value of `amount` of `mint` at unix time `ts`. */
  const usdAt = (mint: string, amount: number, ts: number): { usd: number | null; estimated: boolean } => {
    if (mint === SOL_MINT) {
      const p = priceAt(solSeries, ts * 1000) ?? solNow.usd;
      return { usd: amount * p, estimated: false };
    }
    if (isStable(mint)) return { usd: amount, estimated: false };
    const p = info.get(mint)?.priceUsd;
    return p == null ? { usd: null, estimated: false } : { usd: amount * p, estimated: true };
  };

  // ---- Holdings ----
  const holdings: Holding[] = balances.tokens.map((t) => {
    const i = info.get(t.mint);
    const stable = isStable(t.mint);
    const price = stable ? 1 : (i?.priceUsd ?? null);
    // A token CoinGecko knows but with near-zero pool liquidity is junk, even when it has no price.
    const status: Holding["status"] = stable
      ? "ok"
      : !i
        ? "unknown"
        : (i.liquidityUsd ?? 0) < MONEY_CONFIG.minLiquidityUsd
          ? "illiquid"
          : price == null
            ? "unknown"
            : "ok";
    const n = name(t.mint);
    return {
      mint: t.mint,
      symbol: stable ? tokenSymbol(t.mint) : n.symbol,
      name: n.name,
      image: n.image ?? null,
      amount: t.amount,
      priceUsd: price,
      valueUsd: price == null ? null : t.amount * price,
      change24h: stable ? 0 : (i?.change24h ?? null),
      liquidityUsd: i?.liquidityUsd ?? null,
      status,
    };
  });
  holdings.sort((a, b) => (b.status === "ok" ? (b.valueUsd ?? 0) : -1) - (a.status === "ok" ? (a.valueUsd ?? 0) : -1));
  const solAmount = balances.lamports / 1e9;
  const solValue = solAmount * solNow.usd;
  const holdingsTotal = solValue + holdings.reduce((s, h) => s + (h.status === "ok" ? (h.valueUsd ?? 0) : 0), 0);
  const priced = new Set(toPrice);
  const uncheckedTokens = balances.tokens.filter((t) => !isStable(t.mint) && !priced.has(t.mint)).length;

  // ---- Spending ----
  const items: SpendItem[] = [];
  const tokenSpend = new Map<string, TokenSpend>();
  const recipientTotals = new Map<string, { usd: number; count: number }>();
  const pendingRecipients: { addr: string; item: SpendItem }[] = [];
  let inUsd = 0;
  let feesUsd = 0;
  let feeCount = 0;
  let unpricedCount = 0;
  const dailyFees = new Map<string, number>();

  const spendFor = (mint: string) => {
    let t = tokenSpend.get(mint);
    if (!t) {
      const n = name(mint);
      t = { mint, symbol: n.symbol, name: n.name, image: n.image, spentUsd: 0, soldUsd: 0, heldUsd: null, buys: 0 };
      tokenSpend.set(mint, t);
    }
    return t;
  };

  for (const { tx, deltas, feeSol } of parsed) {
    if (feeSol > 0) {
      const fee = usdAt(SOL_MINT, feeSol, tx.timestamp).usd ?? 0;
      feesUsd += fee;
      feeCount++;
      dailyFees.set(dayKey(tx.timestamp), (dailyFees.get(dayKey(tx.timestamp)) ?? 0) + fee);
    }

    let outs = deltas.filter((d) => d.amount < 0);
    const ins = deltas.filter((d) => d.amount > 0);
    // Drop token-account rent when it rides along with another payment.
    if (outs.length > 1) outs = outs.filter((d) => !(d.mint === SOL_MINT && -d.amount < RENT_SOL));

    const value = (list: Delta[]) => {
      let usd = 0;
      let estimated = false;
      let missing = false;
      for (const d of list) {
        const v = usdAt(d.mint, Math.abs(d.amount), tx.timestamp);
        if (v.usd == null) missing = true;
        else usd += v.usd;
        estimated ||= v.estimated;
      }
      return { usd, estimated, missing };
    };

    if (!outs.length) {
      if (ins.length) inUsd += value(ins).usd;
      continue;
    }

    const outsCash = outs.every((d) => isCash(d.mint));
    const insCash = ins.length > 0 && ins.every((d) => isCash(d.mint));
    const nftIn = ins.find((d) => d.nft);
    const tokenIn = ins.filter((d) => !d.nft && !isCash(d.mint)).sort((a, b) => b.amount - a.amount)[0];

    // Selling a token (or NFT) for SOL/stables is money coming back, not spending.
    if (insCash && !outsCash) {
      const got = value(ins).usd;
      inUsd += got;
      for (const d of outs) if (!d.nft && !isCash(d.mint)) spendFor(d.mint).soldUsd += got / outs.length;
      continue;
    }
    // SOL <-> stablecoin is a conversion: the money is still yours.
    if (insCash && outsCash) continue;

    const paid = outs.filter((d) => !d.nft);
    if (!paid.length) continue; // only NFTs left the wallet; no dollar value to count
    const v = value(paid);
    if (v.missing && v.usd === 0) {
      unpricedCount++;
      continue;
    }

    let category: CategoryId;
    let what: string;
    if (nftIn || tx.type.startsWith("NFT_") || NFT_SOURCES.has(tx.source)) {
      category = "nfts";
      what = tx.type === "NFT_MINT" ? "Minted an NFT" : nftIn ? "Bought an NFT" : "NFT marketplace";
    } else if (tokenIn) {
      category = "tokens";
      const t = spendFor(tokenIn.mint);
      t.spentUsd += v.usd;
      t.buys++;
      what = `Bought ${t.symbol}`;
    } else if (DEFI.test(tx.type) && !/UNSTAKE|WITHDRAW/.test(tx.type)) {
      category = "defi";
      what = tx.type === "STAKE_SOL" ? "Staked SOL" : "Deposited into DeFi";
    } else {
      const to = ins.length ? null : biggestRecipient(wallet, tx);
      const isSystemTransfer = tx.type === "TRANSFER";
      if (to && isSystemTransfer) {
        category = "people";
        what = `Sent ${paid.map((d) => name(d.mint).symbol).join(" + ")}`;
        const item: SpendItem = { signature: tx.signature, timestamp: tx.timestamp, category, usd: v.usd, what, estimated: v.estimated };
        items.push(item);
        pendingRecipients.push({ addr: to, item });
        const r = recipientTotals.get(to) ?? { usd: 0, count: 0 };
        r.usd += v.usd;
        r.count++;
        recipientTotals.set(to, r);
        continue;
      }
      category = "apps";
      what = tx.source && tx.source !== "UNKNOWN" && tx.source !== "SYSTEM_PROGRAM" ? prettySource(tx.source) : "App payment";
    }
    items.push({ signature: tx.signature, timestamp: tx.timestamp, category, usd: v.usd, what, estimated: v.estimated });
  }

  // Recipients that are known exchanges move to their own bucket.
  const labels = await lookupLabels([...recipientTotals.keys()]);
  for (const { addr, item } of pendingRecipients) {
    const l = labels.get(addr);
    if (l?.labelType === "exchange") {
      item.category = "exchanges";
      item.what = `${item.what} to ${l.name}`;
    }
  }
  const recipients: Recipient[] = [...recipientTotals]
    .map(([address, r]) => {
      const l = labels.get(address);
      return { address, name: l?.name ?? null, isExchange: l?.labelType === "exchange", usd: r.usd, count: r.count };
    })
    .sort((a, b) => b.usd - a.usd)
    .slice(0, 8);

  // What's left of each token bought, at today's price.
  const holdingByMint = new Map(holdings.map((h) => [h.mint, h]));
  for (const t of tokenSpend.values()) {
    const h = holdingByMint.get(t.mint);
    t.heldUsd = h ? (h.status === "ok" ? h.valueUsd : 0) : info.get(t.mint)?.priceUsd != null ? 0 : null;
  }

  const byCat = new Map<CategoryId, { usd: number; count: number }>();
  for (const it of items) {
    const c = byCat.get(it.category) ?? { usd: 0, count: 0 };
    c.usd += it.usd;
    c.count++;
    byCat.set(it.category, c);
  }
  if (feeCount) byCat.set("fees", { usd: feesUsd, count: feeCount });

  const daily: MoneyResult["spending"]["daily"] = [];
  for (let d = since; d <= now; d += 86_400) {
    daily.push({ day: dayKey(d), total: 0, byCategory: {} });
  }
  const dayIndex = new Map(daily.map((d, i) => [d.day, i]));
  const addDay = (day: string, cat: CategoryId, usd: number) => {
    const i = dayIndex.get(day);
    if (i == null) return;
    daily[i].total += usd;
    daily[i].byCategory[cat] = (daily[i].byCategory[cat] ?? 0) + usd;
  };
  for (const it of items) addDay(dayKey(it.timestamp), it.category, it.usd);
  for (const [day, usd] of dailyFees) addDay(day, "fees", usd);

  return {
    wallet,
    days,
    since,
    generatedAt: now,
    holdings: {
      totalUsd: holdingsTotal,
      sol: { amount: solAmount, priceUsd: solNow.usd, valueUsd: solValue, change24h: solNow.change24h },
      tokens: holdings,
      uncheckedTokens,
      nftCount: balances.nftCount,
    },
    spending: {
      totalUsd: [...byCat.values()].reduce((s, c) => s + c.usd, 0),
      inUsd,
      byCategory: CATEGORIES.map((c) => ({ id: c.id, ...(byCat.get(c.id) ?? { usd: 0, count: 0 }) })).filter(
        (c) => c.count > 0,
      ),
      tokens: [...tokenSpend.values()].filter((t) => t.spentUsd > 0).sort((a, b) => b.spentUsd - a.spentUsd),
      recipients,
      daily,
      biggest: [...items].sort((a, b) => b.usd - a.usd).slice(0, 8),
      txCount: history.txs.length,
      truncated: history.full,
      estimatedCount: items.filter((i) => i.estimated).length,
      unpricedCount,
    },
  };
}

function prettySource(s: string): string {
  return s
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
