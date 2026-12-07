import "server-only";
import { programLabel } from "@/lib/programs";
import { supabaseAdmin } from "@/lib/supabase";
import type { LabelType, WalletLabel } from "@/lib/trace/types";

/** Label types where a trace stops following funds. */
export const TERMINAL_LABELS: LabelType[] = ["exchange", "bridge", "mixer"];

/**
 * Looks up known programs, curated labels and approved watchlist flags for a batch of addresses.
 * Programs come from a file in the repo and need no database; the rest wait for Supabase.
 * Precedence: program > label > watchlist.
 */
export async function lookupLabels(addresses: string[]): Promise<Map<string, WalletLabel>> {
  const out = new Map<string, WalletLabel>();
  const programs = new Map<string, WalletLabel>();
  for (const a of addresses) {
    const p = programLabel(a);
    if (p) programs.set(a, p);
  }
  addresses = addresses.filter((a) => !programs.has(a));
  if (!addresses.length || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return programs;
  }
  const db = supabaseAdmin();
  const [labels, flags] = await Promise.all([
    db.from("labels").select("address, label_type, name, reason_code, source_url").in("address", addresses),
    db.from("watchlist").select("address, reason_codes").eq("status", "approved").in("address", addresses),
  ]);

  for (const f of flags.data ?? []) {
    out.set(f.address, {
      name: "Flagged wallet",
      labelType: "drainer",
      reasonCodes: f.reason_codes ?? [],
      origin: "watchlist",
    });
  }
  for (const l of labels.data ?? []) {
    out.set(l.address, {
      name: l.name,
      labelType: l.label_type,
      reasonCodes: [l.reason_code],
      sourceUrl: l.source_url,
      origin: "label",
    });
  }
  for (const [a, p] of programs) out.set(a, p);
  return out;
}
