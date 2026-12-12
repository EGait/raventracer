import { chainFromEvmId, txUrl } from "./chains.ts";
import { getJson, num, obj, str } from "./http.ts";
import type { Resolution } from "./types.ts";

/**
 * LI.FI status, the fallback for any bridge: https://li.quest/v1/status?txHash=<sig>
 * (https://docs.li.fi/api-reference/check-the-status-of-a-cross-chain-transfer). Works without a key
 * (100 requests/min); LIFI_API_KEY is sent as x-lifi-api-key when set. A 404 / code 1003 / NOT_FOUND
 * means LI.FI doesn't know the transaction, never that it isn't a bridge transfer.
 */
export async function resolveLifi(signature: string, deadline: number): Promise<Resolution | null> {
  const key = process.env.LIFI_API_KEY;
  const r = await getJson(`https://li.quest/v1/status?txHash=${signature}`, deadline, {
    minGapMs: 700,
    headers: key ? { "x-lifi-api-key": key } : undefined,
  });
  const b = r?.status === 200 ? obj(r.body) : undefined;
  const state = str(b?.status);
  if (!b || !state || state === "NOT_FOUND" || state === "INVALID") return null;

  const rec = obj(b.receiving);
  const chainId = num(rec?.chainId);
  const chain = chainId !== undefined ? chainFromEvmId(chainId) : undefined;
  const txHash = str(rec?.txHash);
  const sub = str(b.substatus);
  const status: Resolution["status"] =
    state === "DONE" && sub === "REFUNDED" ? "refunded"
    : state === "DONE" && txHash ? "confirmed"
    : state === "PENDING" ? "pending"
    : "unresolved";
  const confirmed = status === "confirmed";
  const token = obj(rec?.token);
  const decimals = num(token?.decimals);
  const raw = num(rec?.amount);
  const address = str(b.toAddress);
  const tool = str(b.tool);
  return {
    status,
    dest: chain && address
      ? {
          chain: chain.name,
          chainId: chain.chainId,
          address,
          txHash: confirmed ? txHash : undefined,
          token: str(token?.address),
          amount: raw !== undefined && decimals !== undefined ? raw / 10 ** decimals : undefined,
        }
      : undefined,
    resolvedBy: tool ? `LI.FI (${tool})` : "LI.FI",
    explorerUrl: confirmed ? (str(rec?.txLink) ?? (chain ? txUrl(chain, txHash) : undefined)) : undefined,
  };
}
