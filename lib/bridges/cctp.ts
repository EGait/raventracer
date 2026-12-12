import { CCTP_SOLANA_DOMAIN, chainFromCctpDomain, txUrl } from "./chains.ts";
import { getJson, num, obj, str } from "./http.ts";
import type { Resolution } from "./types.ts";

/** USDC on Solana has 6 decimals; CCTP amounts are in its base units. */
const USDC_DECIMALS = 6;

/**
 * Circle Iris v2 (keyless): /v2/messages/<source domain>?transactionHash=<sig>. Field names per the CCTP
 * OpenAPI spec (https://developers.circle.com/openapi/cctp.yaml). A 404 can just mean "not attested yet".
 * Circle blocks clients that send too many requests, so calls are spaced a full second apart.
 */
export async function resolveCctp(signature: string, deadline: number): Promise<Resolution | null> {
  const r = await getJson(
    `https://iris-api.circle.com/v2/messages/${CCTP_SOLANA_DOMAIN}?transactionHash=${signature}`,
    deadline,
    { minGapMs: 1_000 },
  );
  const msgs = r?.status === 200 ? obj(r.body)?.messages : undefined;
  const msg = Array.isArray(msgs) ? obj(msgs[0]) : undefined;
  const decoded = obj(msg?.decodedMessage);
  const body = obj(decoded?.decodedMessageBody);
  const domain = num(decoded?.destinationDomain);
  const address = str(body?.mintRecipient);
  if (!msg || domain === undefined || !address) return null;
  const chain = chainFromCctpDomain(domain);
  const mintTx = str(msg.destinationMintTxHash);
  const confirmed = str(msg.status) === "complete" && Boolean(mintTx);
  const raw = num(body?.amount);
  const fee = num(body?.feeExecuted) ?? 0;
  return {
    status: confirmed ? "confirmed" : "pending",
    dest: {
      chain: chain.name,
      chainId: chain.chainId,
      address,
      txHash: confirmed ? mintTx : undefined,
      token: "USDC",
      amount: raw !== undefined ? (raw - fee) / 10 ** USDC_DECIMALS : undefined,
    },
    resolvedBy: "Circle Iris",
    explorerUrl: confirmed ? txUrl(chain, mintTx) : undefined,
  };
}
