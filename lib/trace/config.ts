/** Trace engine knobs. Tune here, not in the engine. */
export const TRACE_CONFIG = {
  /** How many hops past the victim to follow. */
  maxHops: 4,
  /** Hard cap on wallets fetched per trace, to protect the Helius budget. */
  maxWallets: 200,
  /** Pages of 100 transactions fetched (Helius max page size is 100). Victim gets more history. */
  maxPagesVictim: 3,
  maxPagesPerWallet: 2,
  /** A downstream wallet that fills every page in the window is treated as a busy service, not followed. */
  busyWalletTxThreshold: 200,
  /** Default lookback when no start time is given. */
  defaultLookbackDays: 7,
  /** Parallel Helius requests per hop level. */
  concurrency: 3,
  /** Minimum gap between Helius requests (free plan allows only a few per second). */
  heliusMinIntervalMs: 400,
  /** Hard deadline for all Helius calls, leaving headroom under Vercel's 60s function limit. */
  timeBudgetMs: 40_000,
  /** Bridge lookups (where funds landed on the other chain): parallel calls, and the time each one gets. */
  bridgeConcurrency: 3,
  bridgeResolveMs: 8_000,
  /** Cache Helius responses this long. */
  cacheTtlSeconds: 600,
  /** Dust thresholds: transfers below these are not followed. */
  dust: {
    solLamports: 10_000_000, // 0.01 SOL
    stableUnits: 1, // USDC/USDT
    otherTokenUnits: 0, // unknown tokens: any nonzero amount counts
  },
} as const;
