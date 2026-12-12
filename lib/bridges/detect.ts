import type { BridgeName } from "../trace/types.ts";

/**
 * Bridge detection by program, not by recipient: bridge deposits land in vaults and PDAs, not at the
 * program ID, so a transaction that calls a known bridge program is the signal.
 * No Next-only imports here, so scripts/check-bridge.mts can run it with plain Node.
 */

type Ix = { programId: string; accounts?: string[]; data?: string };
export type TxInstruction = Ix & { innerInstructions?: Ix[] };

/** The parts of a Helius Enhanced Transaction that detection reads. */
export type BridgeTxLike = {
  signature: string;
  timestamp: number;
  fee?: number;
  feePayer?: string;
  instructions?: TxInstruction[];
  accountData?: {
    account: string;
    nativeBalanceChange: number;
    tokenBalanceChanges?: { userAccount: string; mint: string; rawTokenAmount: { tokenAmount: string; decimals: number } }[];
  }[];
};

/** Funds a wallet sent into a bridge, before any bridge API is asked where they went. */
export type BridgeExit = {
  /** The most specific bridge the transaction calls; it names the handoff. */
  bridge: BridgeName;
  /** Every bridge the transaction calls, most specific first; each one's API is asked in turn. */
  via: BridgeName[];
  from: string;
  srcSignature: string;
  mint: string;
  amount: number;
  timestamp: number;
};

/** Mayan and Allbridge call CCTP or Wormhole under the hood, so the most specific bridge wins. */
const PRIORITY: BridgeName[] = ["mayan", "allbridge", "relay", "cctp", "debridge", "wormhole"];

const NATIVE = "SOL";
const WSOL = "So11111111111111111111111111111111111111112";

/** Bridges whose programs this transaction calls (top-level or inner), most specific first. */
export function bridgesInTx(tx: BridgeTxLike, bridgeOf: (programId: string) => BridgeName | undefined): BridgeName[] {
  const found = new Set<BridgeName>();
  for (const ix of tx.instructions ?? []) {
    for (const p of [ix.programId, ...(ix.innerInstructions ?? []).map((i) => i.programId)]) {
      const b = bridgeOf(p);
      if (b) found.add(b);
    }
  }
  const known = PRIORITY.filter((b) => found.has(b));
  return known.length || !found.size ? known : ["unknown"];
}

/**
 * What `wallet` gave up in the transaction, from its net balance changes: the largest token loss
 * (wSOL counts as SOL), else its SOL loss less the fee it paid. Swaps inside the same transaction
 * net out, so SOL swapped to USDC and bridged shows as SOL. Null when the wallet lost nothing that
 * passes `isDust`, e.g. it was on the receiving end of a bridge.
 */
export function netLoss(
  tx: BridgeTxLike,
  wallet: string,
  isDust: (mint: string, amount: number) => boolean,
): { mint: string; amount: number } | null {
  const tokens = new Map<string, number>();
  let lamports = 0;
  for (const a of tx.accountData ?? []) {
    if (a.account === wallet) lamports += a.nativeBalanceChange;
    for (const t of a.tokenBalanceChanges ?? []) {
      if (t.userAccount !== wallet) continue;
      const delta = Number(t.rawTokenAmount.tokenAmount) / 10 ** t.rawTokenAmount.decimals;
      if (t.mint === WSOL) lamports += delta * 1e9;
      else tokens.set(t.mint, (tokens.get(t.mint) ?? 0) + delta);
    }
  }
  if (tx.feePayer === wallet && tx.fee) lamports += tx.fee;

  let best: { mint: string; amount: number } | null = null;
  for (const [mint, delta] of tokens) {
    const amount = -delta;
    if (amount > 0 && !isDust(mint, amount) && (!best || amount > best.amount)) best = { mint, amount };
  }
  if (best) return best;
  const sol = -lamports / 1e9;
  return sol > 0 && !isDust(NATIVE, sol) ? { mint: NATIVE, amount: sol } : null;
}
