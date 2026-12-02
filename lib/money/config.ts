/** "Where's my money" knobs. Tune here, not in the engine. */
export const MONEY_CONFIG = {
  /** Lookback choices offered in the UI, in days. The first is the default. */
  periods: [30, 7, 90] as const,
  /** Pages of 100 transactions read from Helius. */
  maxPages: 8,
  /** Hard deadline for Helius history calls, under Vercel's 60s limit. */
  timeBudgetMs: 35_000,
  /** Most token mints sent to CoinGecko per lookup (spam-heavy wallets hold hundreds). */
  maxPricedTokens: 150,
  /** Below this much pool liquidity a token can't realistically be sold, so it isn't counted as money. */
  minLiquidityUsd: 5_000,
} as const;
