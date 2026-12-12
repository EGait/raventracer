/**
 * Runs bridge detection and the resolvers on one Solana transaction and prints the handoff.
 * Uses the same code as the trace (lib/bridges), without the cache.
 *
 *   npm run bridge:check -- <solana signature> [sending wallet]
 *
 * Without a wallet, the fee payer is tried first, then wallets whose token balance fell (biggest drop
 * first): relayers pay the fees for gasless bridges, and swap pools lose tokens too.
 */
import { readFileSync } from "node:fs";
import { bridgesInTx, netLoss, type BridgeTxLike } from "../lib/bridges/detect.ts";
import { resolveHandoff } from "../lib/bridges/index.ts";
import { TRACE_CONFIG } from "../lib/trace/config.ts";
import type { BridgeName } from "../lib/trace/types.ts";
import { isStable, SOL_MINT } from "../lib/tokens.ts";

/** Same dust rule as the trace engine. */
function isDustAmount(mint: string, amount: number): boolean {
  if (mint === SOL_MINT) return amount * 1e9 < TRACE_CONFIG.dust.solLamports;
  if (isStable(mint)) return amount < TRACE_CONFIG.dust.stableUnits;
  return amount <= TRACE_CONFIG.dust.otherTokenUnits;
}

const [signature, walletArg] = process.argv.slice(2);
if (!signature) {
  console.error("Usage: npm run bridge:check -- <solana signature> [sending wallet]");
  process.exit(2);
}
const key = process.env.HELIUS_API_KEY;
if (!key) {
  console.error("HELIUS_API_KEY is not set (put it in .env.local).");
  process.exit(2);
}

type Program = { id: string; bridge?: BridgeName };
const { programs } = JSON.parse(readFileSync("lib/trace/programs.json", "utf8")) as { programs: Program[] };
const bridgeOf = new Map(programs.filter((p) => p.bridge).map((p) => [p.id, p.bridge!]));

const res = await fetch(`https://api.helius.xyz/v0/transactions?api-key=${key}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ transactions: [signature] }),
});
const [tx] = (await res.json()) as BridgeTxLike[];
if (!tx) {
  console.error(`Helius returned no transaction for ${signature} (HTTP ${res.status}).`);
  process.exit(1);
}

const via = bridgesInTx(tx, (id) => bridgeOf.get(id));
console.log(`Bridge detected: ${via.join(", ") || "none"}`);
if (!via.length) process.exit(1);

// Candidate senders: the fee payer, then owners whose token balance fell (biggest drop first).
const drops = new Map<string, number>();
for (const a of tx.accountData ?? []) {
  for (const t of a.tokenBalanceChanges ?? []) {
    const d = Number(t.rawTokenAmount.tokenAmount);
    if (d < 0) drops.set(t.userAccount, Math.min(drops.get(t.userAccount) ?? 0, d));
  }
}
const candidates = walletArg
  ? [walletArg]
  : [...(tx.feePayer ? [tx.feePayer] : []), ...[...drops].sort((a, b) => a[1] - b[1]).map(([w]) => w)];
let wallet: string | undefined;
let lost: { mint: string; amount: number } | null = null;
for (const w of candidates) {
  lost = netLoss(tx, w, isDustAmount);
  if (lost) {
    wallet = w;
    break;
  }
}
if (!wallet || !lost) {
  console.log("No wallet lost funds in this transaction, so it isn't a bridge exit (it may be a delivery into Solana).");
  process.exit(1);
}
console.log(`Sender: ${wallet}\nSent: ${lost.amount} ${lost.mint}`);

const started = Date.now();
const handoff = await resolveHandoff(
  { bridge: via[0], via, from: wallet, srcSignature: signature, timestamp: tx.timestamp, ...lost },
  Date.now() + 15_000,
);
console.log(`Resolved in ${Date.now() - started} ms:`);
console.log(JSON.stringify(handoff, null, 2));
process.exitCode = handoff.status === "unresolved" ? 1 : 0;
