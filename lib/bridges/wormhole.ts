import { chainFromWormholeId, txUrl } from "./chains.ts";
import { getJson, num, obj, str } from "./http.ts";
import type { Resolution } from "./types.ts";

/**
 * Wormholescan operations lookup: https://api.wormholescan.io/api/v1/operations?txHash=<sig> (keyless).
 * Only operations that start on Solana (Wormhole chain 1) count; a redeem into Solana is not an exit.
 * The destination is confirmed once `targetChain.status` is "completed" with a transaction hash.
 */
export async function resolveWormhole(signature: string, deadline: number): Promise<Resolution | null> {
  const r = await getJson(`https://api.wormholescan.io/api/v1/operations?txHash=${signature}`, deadline);
  if (r?.status !== 200) return null;
  const ops = obj(r.body)?.operations;
  const op = (Array.isArray(ops) ? ops : []).map(obj).find((o) => num(obj(o?.sourceChain)?.chainId) === 1);
  if (!op) return null;

  const std = obj(obj(op.content)?.standarizedProperties);
  const toChain = num(std?.toChain);
  const toAddress = str(std?.toAddress);
  if (toChain === undefined || !toAddress) return null;
  const chain = chainFromWormholeId(toChain);
  const target = obj(op.targetChain);
  const txHash = str(obj(target?.transaction)?.txHash);
  const done = str(target?.status) === "completed" && Boolean(txHash);
  return {
    status: done ? "confirmed" : "pending",
    dest: {
      chain: chain.name,
      chainId: chain.chainId,
      address: toAddress,
      txHash: done ? txHash : undefined,
      // tokenAddress is on tokenChain (where the token was born), so it's only the destination token there.
      token: num(std?.tokenChain) === toChain ? str(std?.tokenAddress) : undefined,
      amount: num(obj(op.data)?.tokenAmount),
    },
    resolvedBy: "Wormholescan",
    explorerUrl: done ? txUrl(chain, txHash) : undefined,
  };
}
