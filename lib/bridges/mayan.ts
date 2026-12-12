import { chainFromWormholeId, txUrl } from "./chains.ts";
import { getJson, num, obj, str } from "./http.ts";
import type { Resolution } from "./types.ts";

/**
 * Mayan explorer API (keyless, rate limited per IP): https://explorer-api.mayan.finance/v3/swap/trx/<sig>.
 * Per https://docs.mayan.finance/build/track-transactions, build on `clientStatus`: INPROGRESS is the only
 * non-final value; COMPLETED and REFUNDED are final. `destChain` is a Wormhole chain ID. `fulfillTxHash`
 * is the destination transaction (for Swift, `redeemTxHash` is a Solana unlock, so it isn't used).
 */
export async function resolveMayan(signature: string, deadline: number): Promise<Resolution | null> {
  const r = await getJson(`https://explorer-api.mayan.finance/v3/swap/trx/${signature}`, deadline, { minGapMs: 500 });
  const b = r?.status === 200 ? obj(r.body) : undefined;
  const destChain = num(b?.destChain);
  const address = str(b?.destAddress);
  if (!b || destChain === undefined || !address) return null;
  const chain = chainFromWormholeId(destChain);
  const fillTx = str(b.fulfillTxHash);
  const cs = str(b.clientStatus);
  const status: Resolution["status"] =
    cs === "COMPLETED" ? (fillTx ? "confirmed" : "unresolved")
    : cs === "REFUNDED" ? "refunded"
    : cs === "INPROGRESS" ? "pending"
    : "unresolved";
  const confirmed = status === "confirmed";
  return {
    status,
    dest: {
      chain: chain.name,
      chainId: chain.chainId,
      address,
      txHash: confirmed ? fillTx : undefined,
      token: str(b.toTokenAddress),
      amount: num(b.toAmount),
    },
    resolvedBy: "Mayan Explorer",
    explorerUrl: confirmed ? txUrl(chain, fillTx) : undefined,
  };
}
