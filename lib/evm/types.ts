/** Following bridged funds on Ethereum. Shared by the engine, the API route, the page and the exports. */

/** "ETH" for ether, else the ERC-20 contract address (lowercase). */
export type EvmToken = string;

export type EvmLabel = {
  name: string;
  /** exchange: a trace stops here. protocol: a named app or service. contract: unnamed smart contract. */
  kind: "exchange" | "protocol" | "contract";
  /** Where the name came from. */
  source: "Blockscout" | "onchain";
};

export type EvmStop =
  | "labeled" // an exchange
  | "contract" // funds went into a smart contract (DEX, bridge, app): not followed
  | "hop_limit"
  | "no_outflows"
  | "busy_wallet"
  | "wallet_cap"
  | "fetch_failed";

export type EvmTransfer = {
  id: string;
  from: string;
  to: string;
  token: EvmToken;
  symbol: string;
  amount: number;
  timestamp: number;
  block: number;
  hash: string;
  /** 1 = from the address the bridge paid out to. */
  hop: number;
};

export type EvmNode = {
  address: string;
  /** 0 = where the bridge delivered the funds. */
  hop: number;
  label?: EvmLabel;
  stop?: EvmStop;
  /** Traced tokens received, by token. */
  received: Record<EvmToken, number>;
};

export type EvmTrace = {
  chain: "Ethereum";
  chainId: 1;
  /** Where the bridge delivered the funds, and the Solana bridge transaction this continues. */
  start: string;
  sourceSignature: string;
  /** Tokens followed (what arrived from the bridge), with symbols. */
  followed: { token: EvmToken; symbol: string }[];
  nodes: EvmNode[];
  edges: EvmTransfer[];
  endpoints: EvmNode[];
  stats: { walletsVisited: number; truncated: boolean; fetchFailed: number };
  /** Data sources that answered. */
  sources: string[];
  config: { maxHops: number; maxWallets: number };
};

export const ETHERSCAN = "https://etherscan.io";
export const etherscanAddress = (a: string) => `${ETHERSCAN}/address/${a}`;
export const etherscanTx = (h: string) => `${ETHERSCAN}/tx/${h}`;
