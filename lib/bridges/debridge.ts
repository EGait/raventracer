import { chainFromDebridgeId, txUrl } from "./chains.ts";
import { getJson, num, obj, str } from "./http.ts";
import type { Resolution } from "./types.ts";

const API = "https://dln-api.debridge.finance/api";

/** deBridge wraps most values as { stringValue, ... }; some are plain strings. */
const sv = (v: unknown) => str(v) ?? str(obj(v)?.stringValue);

const FILLED = new Set(["Fulfilled", "SentUnlock", "ClaimedUnlock"]);
// The docs' table says SentOrderCancel; their diagram says SentOrderCancelled. Accept both.
const CANCELLED = new Set(["OrderCancelled", "SentOrderCancel", "SentOrderCancelled", "ClaimedOrderCancel"]);

/**
 * deBridge DLN (keyless): /Transaction/<sig>/orderIds, then /Orders/<orderId>.
 * Order states: https://docs.debridge.com/dln-details/integration-guidelines/order-creation/order-tracking-api/order-states
 */
export async function resolveDebridge(signature: string, deadline: number): Promise<Resolution | null> {
  const ids = await getJson(`${API}/Transaction/${signature}/orderIds`, deadline);
  const list = obj(ids?.body)?.orderIds;
  const orderId = Array.isArray(list) ? sv(list[0]) : undefined;
  if (ids?.status !== 200 || !orderId) return null;

  const r = await getJson(`${API}/Orders/${orderId}`, deadline);
  const o = r?.status === 200 ? obj(r.body) : undefined;
  if (!o) return null;
  const take = obj(o.takeOfferWithMetadata);
  const chainId = num(obj(take?.chainId)?.bigIntegerValue) ?? num(sv(take?.chainId));
  const address = sv(o.receiverDst);
  if (chainId === undefined || !address) return null;
  const chain = chainFromDebridgeId(chainId);

  const state = str(o.state) ?? "";
  const fillTx = sv(obj(o.fulfilledDstEventMetadata)?.transactionHash);
  const status: Resolution["status"] = FILLED.has(state)
    ? fillTx ? "confirmed" : "pending"
    : CANCELLED.has(state) ? "refunded"
    : state === "Created" ? "pending"
    : "unresolved";
  const decimals = num(take?.decimals);
  const filled = num(sv(o.actualFulfillAmount));
  const raw = filled && filled > 0 ? filled : num(sv(take?.amount));
  const confirmed = status === "confirmed";
  return {
    status,
    dest: {
      chain: chain.name,
      chainId: chain.chainId,
      address,
      txHash: confirmed ? fillTx : undefined,
      token: sv(take?.tokenAddress),
      amount: raw !== undefined && decimals !== undefined ? raw / 10 ** decimals : undefined,
    },
    resolvedBy: "deBridge",
    explorerUrl: confirmed ? txUrl(chain, fillTx) : undefined,
  };
}
