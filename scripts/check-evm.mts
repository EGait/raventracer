/**
 * Follows bridged funds on Ethereum from one destination address, with the same code as the site
 * (lib/evm), without the cache. Prints every transfer and where each branch stopped.
 *
 *   npm run evm:check -- <0x address> [destination tx hash] [unix time]
 */
import { traceEvm } from "../lib/evm/trace.ts";

const [address, txHash, since] = process.argv.slice(2);
if (!/^0x[0-9a-fA-F]{40}$/.test(address ?? "")) {
  console.error("Usage: npm run evm:check -- <0x address> [destination tx hash] [unix time]");
  process.exit(2);
}
const started = Date.now();
const t = await traceEvm(
  {
    address,
    txHash: txHash && /^0x[0-9a-fA-F]{64}$/.test(txHash) ? txHash : undefined,
    since: Number(since) || Math.floor(Date.now() / 1000) - 7 * 86_400,
    sourceSignature: "(check script)",
  },
  Date.now() + 45_000,
);
console.log(`Followed ${t.followed.map((f) => f.symbol).join(", ") || "everything"} in ${Date.now() - started} ms via ${t.sources.join(", ") || "nothing"}`);
for (const e of t.edges) console.log(`  hop ${e.hop}  ${e.from} -> ${e.to}  ${e.amount} ${e.symbol}  ${e.hash}`);
for (const n of t.endpoints) console.log(`  end ${n.address} (hop ${n.hop}): ${n.stop}${n.label ? `, ${n.label.kind} "${n.label.name}"` : ""}`);
console.log(JSON.stringify(t.stats));
