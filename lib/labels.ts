import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import type { LabelType, WalletLabel } from "@/lib/trace/types";

/** Label types where a trace stops following funds. */
export const TERMINAL_LABELS: LabelType[] = ["exchange", "bridge", "mixer"];

/**
 * Looks up curated labels and approved watchlist flags for a batch of addresses.
 * Returns an empty map until Supabase is configured. Labels win over watchlist.
 */
export async function lookupLabels(addresses: string[]): Promise<Map<string, WalletLabel>> {
  const out = new Map<string, WalletLabel>();
  if (!addresses.length || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return out;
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
  return out;
}
