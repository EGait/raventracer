/**
 * Chain names, EVM chain IDs and explorers for bridge destinations. Each bridge numbers chains its own way:
 *  - EVM chain IDs as listed on https://docs.debridge.com/home/architecture/supported-chains (LI.FI uses these too)
 *  - Wormhole chain IDs (Wormholescan, Mayan): sdk/vaa/structs.go in https://github.com/wormhole-foundation/wormhole
 *  - Circle CCTP domains: https://developers.circle.com/cctp/concepts/supported-chains-and-domains
 *  - deBridge internal IDs for non-EVM chains: the deBridge supported-chains page above
 * A chain missing from these maps still shows, as "Chain <id>".
 */

export type Chain = { name: string; chainId?: number; explorer?: string };

const evm = (name: string, chainId: number, explorer: string): Chain => ({ name, chainId, explorer });

const EVM: Record<number, Chain> = {
  1: evm("Ethereum", 1, "https://etherscan.io"),
  10: evm("Optimism", 10, "https://optimistic.etherscan.io"),
  56: evm("BNB Chain", 56, "https://bscscan.com"),
  137: evm("Polygon", 137, "https://polygonscan.com"),
  8453: evm("Base", 8453, "https://basescan.org"),
  42161: evm("Arbitrum", 42161, "https://arbiscan.io"),
  43114: evm("Avalanche", 43114, "https://snowtrace.io"),
  59144: evm("Linea", 59144, "https://lineascan.build"),
};

const SOLANA: Chain = { name: "Solana", explorer: "https://solscan.io" };

const WORMHOLE: Record<number, Chain> = {
  1: SOLANA,
  2: EVM[1],
  4: EVM[56],
  5: EVM[137],
  6: EVM[43114],
  14: { name: "Celo" },
  16: { name: "Moonbeam" },
  21: { name: "Sui" },
  22: { name: "Aptos" },
  23: EVM[42161],
  24: EVM[10],
  30: EVM[8453],
  37: { name: "X Layer" },
  38: EVM[59144],
  39: { name: "Berachain" },
  40: { name: "Sei EVM" },
  44: { name: "Unichain" },
  45: { name: "World Chain" },
  46: { name: "Ink" },
  47: { name: "HyperEVM" },
  48: { name: "Monad" },
  52: { name: "Sonic" },
  55: { name: "Plume" },
};

const CCTP_DOMAIN: Record<number, Chain> = {
  0: EVM[1],
  1: EVM[43114],
  2: EVM[10],
  3: EVM[42161],
  5: SOLANA,
  6: EVM[8453],
  7: EVM[137],
  8: { name: "Sui" },
  9: { name: "Aptos" },
};

/** Solana's CCTP domain, used to look up messages that left Solana. */
export const CCTP_SOLANA_DOMAIN = 5;

const DEBRIDGE_INTERNAL: Record<number, Chain> = {
  7565164: SOLANA,
  100000022: { name: "HyperEVM" },
  100000026: { name: "TRON" },
  100000030: { name: "Monad" },
};

const unknown = (id: number | string): Chain => ({ name: `Chain ${id}` });

export const chainFromEvmId = (id: number): Chain => EVM[id] ?? unknown(id);
export const chainFromWormholeId = (id: number): Chain => WORMHOLE[id] ?? unknown(`${id} (Wormhole)`);
export const chainFromCctpDomain = (domain: number): Chain => CCTP_DOMAIN[domain] ?? unknown(`${domain} (CCTP domain)`);
export const chainFromDebridgeId = (id: number): Chain => DEBRIDGE_INTERNAL[id] ?? EVM[id] ?? unknown(id);

/** Link to a transaction on the chain's explorer, when we know the explorer. */
export function txUrl(chain: Chain, txHash: string | undefined): string | undefined {
  return chain.explorer && txHash ? `${chain.explorer}/tx/${txHash}` : undefined;
}

/** Link to an address on the chain's explorer, when we know the explorer. */
export function addressUrl(chainName: string, address: string): string | undefined {
  const chain = [...Object.values(EVM), SOLANA].find((c) => c.name === chainName);
  if (!chain?.explorer) return undefined;
  return `${chain.explorer}/${chain === SOLANA ? "account" : "address"}/${address}`;
}
