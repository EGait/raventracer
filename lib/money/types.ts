/** Where money went, in plain-English buckets. Order is fixed: it sets chart colors. */
export const CATEGORIES = [
  { id: "tokens", label: "Buying tokens", hint: "Swaps where you paid SOL, stablecoins or another token for a token." },
  { id: "nfts", label: "NFTs", hint: "Mints, purchases and bids on NFT marketplaces." },
  {
    id: "people",
    label: "Wallets we don't recognize",
    hint: "Transfers to wallets we can't name. Exchanges give every customer their own deposit address, so some of these may be your exchange deposits.",
  },
  {
    id: "exchanges",
    label: "Sent to exchanges",
    hint: "Transfers to exchange wallets on our verified list. We only add an exchange's addresses when it publishes them itself.",
  },
  { id: "defi", label: "Staking & DeFi", hint: "Staking, lending and liquidity deposits. This money is parked, not gone." },
  { id: "apps", label: "Apps & other", hint: "Payments to apps and programs we couldn't put in another bucket." },
  { id: "fees", label: "Network fees", hint: "What Solana charged to process your transactions." },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export type Holding = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  amount: number;
  priceUsd: number | null;
  valueUsd: number | null;
  change24h: number | null;
  liquidityUsd: number | null;
  /** ok: priced with a real market. illiquid: too little liquidity to sell. unknown: no CoinGecko data. */
  status: "ok" | "illiquid" | "unknown";
};

export type TokenSpend = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  spentUsd: number;
  /** What you got back selling it in the same period. */
  soldUsd: number;
  /** What you still hold of it, at today's price. Null when CoinGecko has no price. */
  heldUsd: number | null;
  buys: number;
};

export type Recipient = { address: string; name: string | null; isExchange: boolean; usd: number; count: number };

export type SpendItem = {
  signature: string;
  timestamp: number;
  category: CategoryId;
  usd: number;
  what: string;
  /** True when part of the value used today's price instead of the price at the time. */
  estimated: boolean;
};

export type MoneyResult = {
  wallet: string;
  days: number;
  since: number;
  generatedAt: number;
  holdings: {
    totalUsd: number;
    sol: { amount: number; priceUsd: number; valueUsd: number; change24h: number | null };
    tokens: Holding[];
    /** Tokens left unchecked because the wallet holds more than we price. */
    uncheckedTokens: number;
    nftCount: number;
  };
  spending: {
    totalUsd: number;
    inUsd: number;
    byCategory: { id: CategoryId; usd: number; count: number }[];
    tokens: TokenSpend[];
    recipients: Recipient[];
    /** One entry per day, oldest first: spend per category. */
    daily: { day: string; total: number; byCategory: Partial<Record<CategoryId, number>> }[];
    biggest: SpendItem[];
    txCount: number;
    /** History was cut short by the page cap. */
    truncated: boolean;
    estimatedCount: number;
    unpricedCount: number;
  };
};
