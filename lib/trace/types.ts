export type LabelType = "exchange" | "bridge" | "mixer" | "drainer" | "phishing" | "protocol";

export type WalletLabel = {
  name: string;
  labelType: LabelType;
  reasonCodes: string[];
  sourceUrl?: string;
  /** "label" = curated labels table, "watchlist" = approved community flag, "program" = known program list */
  origin: "label" | "watchlist" | "program";
};

/** A pattern Raven Tracer spotted itself. Always shown as "looks like", never as a verdict. */
export type TraceHint = {
  source: "rules";
  category: "exchange_deposit";
  text: string;
  /** Transaction signatures behind the hint. */
  evidence: string[];
};

export type TransferKind = "SOL" | "SPL" | "NFT";

export type TraceEdge = {
  id: string;
  from: string;
  to: string;
  kind: TransferKind;
  mint: string; // "SOL" for native
  amount: number; // UI units (SOL, not lamports)
  timestamp: number; // unix seconds
  signature: string;
  hop: number; // 1 = victim -> first receiver
};

/** Why a branch stopped. */
export type StopReason =
  | "labeled" // hit exchange / bridge / mixer
  | "program" // a known program (DEX, launchpad, system): not a suspect
  | "hop_limit"
  | "no_outflows" // funds still sitting there (as far as we can see)
  | "busy_wallet" // so much activity it's probably a service; not followed
  | "wallet_cap" // trace hit maxWallets
  | "fetch_failed"; // Helius kept erroring for this wallet

export type TraceNode = {
  address: string;
  hop: number;
  label?: WalletLabel;
  hints?: TraceHint[];
  isVictim?: boolean;
  stop?: StopReason;
  /** total received from traced flow, per mint */
  received: Record<string, number>;
};

export type TraceResult = {
  victim: string;
  since: number;
  generatedAt: number;
  nodes: TraceNode[];
  edges: TraceEdge[];
  endpoints: TraceNode[];
  stats: {
    walletsVisited: number;
    truncated: boolean;
    dustSkipped: number;
    swapsSeen: number;
    fetchFailed: number;
    marketplaceSeen: number;
  };
  /** Victim's marketplace transactions (sales, listings, bids): shown, never traced. */
  marketplace: { signature: string; timestamp: number; type: string; source: string; description: string }[];
  config: { maxHops: number; maxWallets: number };
};
