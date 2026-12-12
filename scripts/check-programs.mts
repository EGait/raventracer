/**
 * Checks lib/trace/programs.json: no duplicates, every entry has a source, and every ID is an
 * executable program on mainnet (one getMultipleAccounts call per 100 IDs, 1 Helius credit each).
 *
 *   npm run programs:check
 */
import { readFileSync } from "node:fs";

type Program = { id: string; name: string; kind: string; source: string; bridge?: string };
const { programs } = JSON.parse(readFileSync("lib/trace/programs.json", "utf8")) as { programs: Program[] };
const KINDS = new Set(["system", "dex", "aggregator", "launchpad", "bridge"]);
const BRIDGES = new Set(["wormhole", "debridge", "mayan", "cctp", "allbridge", "relay"]);
const errors: string[] = [];
const seen = new Set<string>();
for (const p of programs) {
  if (seen.has(p.id)) errors.push(`duplicate ${p.id}`);
  seen.add(p.id);
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.id)) errors.push(`bad id ${p.id}`);
  if (!p.name) errors.push(`no name for ${p.id}`);
  if (!KINDS.has(p.kind)) errors.push(`bad kind "${p.kind}" for ${p.id}`);
  if (!/^https:\/\//.test(p.source)) errors.push(`no https source for ${p.id}`);
  if (p.kind === "bridge" && !BRIDGES.has(p.bridge ?? "")) errors.push(`bridge entry ${p.id} needs "bridge": one of ${[...BRIDGES].join(", ")}`);
  if (p.kind !== "bridge" && p.bridge) errors.push(`${p.id} has "bridge" but kind "${p.kind}"`);
}

const key = process.env.HELIUS_API_KEY;
if (!key) {
  console.log("HELIUS_API_KEY not set: skipped the onchain check.");
} else {
  for (let i = 0; i < programs.length; i += 100) {
    const batch = programs.slice(i, i + 100);
    const res = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getMultipleAccounts",
        params: [batch.map((p) => p.id), { encoding: "base64", dataSlice: { offset: 0, length: 0 } }],
      }),
    });
    const body = (await res.json()) as { result?: { value: ({ executable: boolean } | null)[] } };
    if (!body.result) throw new Error(`RPC failed: ${JSON.stringify(body).slice(0, 200)}`);
    body.result.value.forEach((acct, j) => {
      if (!acct?.executable) errors.push(`${batch[j].name} ${batch[j].id} is not an executable program onchain`);
    });
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`${programs.length} programs OK`);
