/**
 * Validates every supabase/seed/labels*.csv and upserts them into the `labels` table.
 * Generated files (labels-okx.csv, ...) load first; hand-curated labels.csv loads last and wins.
 *
 *   npm run labels:check   validate only (no database needed)
 *   npm run labels:seed    validate, then upsert with the service role key from .env.local
 *
 * Rules (SPEC "Labels and reason codes"): never invent addresses; every row needs a source_url.
 */
import { readdirSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const DIR = "supabase/seed";
const FILES = readdirSync(DIR)
  .filter((f) => /^labels.*\.csv$/.test(f))
  .sort((a, b) => (a === "labels.csv" ? 1 : b === "labels.csv" ? -1 : a.localeCompare(b)))
  .map((f) => `${DIR}/${f}`);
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

type Row = { address: string; label_type: string; name: string; reason_code: string; source_url: string };
const expected = ["address", "label_type", "name", "reason_code", "source_url"];
const errors: string[] = [];
const byAddress = new Map<string, Row>();
let overridden = 0;

for (const file of FILES) {
  const [header, ...data] = parseCsv(readFileSync(file, "utf8"));
  if (header?.join(",") !== expected.join(",")) {
    errors.push(`${file}: header must be ${expected.join(",")}`);
    continue;
  }
  const seen = new Set<string>();
  let count = 0;
  data.forEach((cells, i) => {
    const at = `${file} row ${i + 1}`;
    const [address, label_type, name, reason_code, source_url] = cells;
    if (cells.length !== 5) errors.push(`${at}: expected 5 columns, got ${cells.length}`);
    if (!BASE58.test(address ?? "")) errors.push(`${at}: invalid Solana address "${address}"`);
    if (seen.has(address)) errors.push(`${at}: duplicate address ${address}`);
    seen.add(address);
    if (!LABEL_TYPES.includes(label_type as (typeof LABEL_TYPES)[number]))
      errors.push(`${at}: label_type must be one of ${LABEL_TYPES.join("|")}`);
    else if (!REASON_FOR_TYPE[label_type].includes(reason_code))
      errors.push(`${at}: reason_code ${reason_code} doesn't fit label_type ${label_type}`);
    if (!name) errors.push(`${at}: name is required`);
    if (!/^https:\/\/\S+$/.test(source_url ?? "")) errors.push(`${at}: source_url must be an https URL`);
    if (byAddress.has(address)) overridden++;
    byAddress.set(address, { address, label_type, name, reason_code, source_url });
    count++;
  });
  console.log(`${file}: ${count} row(s)`);
}

if (errors.length) {
  console.error(`${errors.length} problem(s)\n  ${errors.slice(0, 50).join("\n  ")}`);
  process.exit(1);
}
const rows = [...byAddress.values()];
console.log(`${rows.length} valid label(s)${overridden ? `, ${overridden} overridden by labels.csv` : ""}`);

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
  const BATCH = 1000;
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await db.from("labels").upsert(rows.slice(i, i + BATCH), { onConflict: "address" });
    if (error) {
      console.error(`Upsert failed at rows ${i}-${i + BATCH}:`, error.message);
      process.exit(1);
    }
  }
  console.log(`Upserted ${rows.length} label(s).`);
}
