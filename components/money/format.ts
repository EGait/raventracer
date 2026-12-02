import { CATEGORIES, type CategoryId } from "@/lib/money/types";

export function usd(n: number, opts: { compact?: boolean } = {}): string {
  if (n > 0 && n < 0.01) return "<$0.01";
  if (opts.compact && Math.abs(n) >= 10_000) {
    return n.toLocaleString("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
  }
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2,
  });
}

export function pct(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

export function amount(n: number): string {
  if (n >= 1_000_000) return n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
  return n.toLocaleString("en-US", { maximumFractionDigits: n >= 1 ? 2 : 6 });
}

const INDEX = new Map(CATEGORIES.map((c, i) => [c.id, i]));

/** Fixed color per category (never by rank), from the --series-N theme tokens. */
export function catColor(id: CategoryId): string {
  return `var(--series-${(INDEX.get(id) ?? 0) + 1})`;
}

export function catLabel(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function catHint(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.hint ?? "";
}
