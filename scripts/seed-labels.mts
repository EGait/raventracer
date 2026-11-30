/**
 * Validates supabase/seed/labels.csv and upserts it into the `labels` table.
 *
 *   npm run labels:check   validate only (no database needed)
 *   npm run labels:seed    validate, then upsert with the service role key from .env.local
 *
 * Rules (SPEC "Labels and reason codes"): never invent addresses; every row needs a source_url.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const FILE = "supabase/seed/labels.csv";
const LABEL_TYPES = ["exchange", "bridge", "mixer", "drainer", "phishing", "protocol"] as const;
const REASON_FOR_TYPE: Record<string, string[]> = {
  exchange: ["EX01"],
  bridge: ["BR01"],
  mixer: ["MX01"],
  drainer: ["DR01", "DR02", "DR03", "DR04"],
  phishing: ["DR04"],
  protocol: ["EX01", "BR01", "MX01", "DR01", "DR02", "DR03", "DR04"],
};
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Minimal CSV: commas, double-quoted fields, "" escapes, # comment lines. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const cells: string[] = [];
    let cur = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") {
        cells.push(cur.trim());
        cur = "";
      } else cur += c;
    }
    cells.push(cur.trim());
    rows.push(cells);
  }
  return rows;
}

const [header, ...data] = parseCsv(readFileSync(FILE, "utf8"));
const expected = ["address", "label_type", "name", "reason_code", "source_url"];
if (header?.join(",") !== expected.join(",")) {
  console.error(`Header must be: ${expected.join(",")}`);
  process.exit(1);
}

const errors: string[] = [];
const seen = new Set<string>();
const rows = data.map((cells, i) => {
  const line = i + 2;
  const [address, label_type, name, reason_code, source_url] = cells;
  if (cells.length !== 5) errors.push(`row ${line}: expected 5 columns, got ${cells.length}`);
  if (!BASE58.test(address ?? "")) errors.push(`row ${line}: invalid Solana address "${address}"`);
  if (seen.has(address)) errors.push(`row ${line}: duplicate address ${address}`);
  seen.add(address);
  if (!LABEL_TYPES.includes(label_type as (typeof LABEL_TYPES)[number]))
    errors.push(`row ${line}: label_type must be one of ${LABEL_TYPES.join("|")}`);
  else if (!REASON_FOR_TYPE[label_type].includes(reason_code))
    errors.push(`row ${line}: reason_code ${reason_code} doesn't fit label_type ${label_type}`);
  if (!name) errors.push(`row ${line}: name is required`);
  if (!/^https:\/\/\S+$/.test(source_url ?? "")) errors.push(`row ${line}: source_url must be an https URL`);
  return { address, label_type, name, reason_code, source_url };
});

if (errors.length) {
  console.error(`${FILE}: ${errors.length} problem(s)\n  ${errors.join("\n  ")}`);
  process.exit(1);
}
console.log(`${FILE}: ${rows.length} valid label(s)`);

if (process.argv.includes("--write")) {
  // Accept the REST endpoint (…/rest/v1/) if that was pasted instead of the project URL.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }
  if (!rows.length) {
    console.log("Nothing to upsert.");
    process.exit(0);
  }
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { error } = await db.from("labels").upsert(rows, { onConflict: "address" });
  if (error) {
    console.error("Upsert failed:", error.message);
    process.exit(1);
  }
  console.log(`Upserted ${rows.length} label(s).`);
}
