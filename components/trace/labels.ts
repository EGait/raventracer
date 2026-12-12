import type { StopReason, TraceNode } from "@/lib/trace/types";

export const STOP_TEXT: Record<StopReason, string> = {
  labeled: "Labeled endpoint",
  program: "Known program, not a suspect: not followed",
  hop_limit: "Hop limit reached",
  no_outflows: "Funds still here",
  busy_wallet: "High-activity wallet (likely a service), not followed",
  wallet_cap: "Not followed (trace size or time limit)",
  fetch_failed: "Couldn't fetch history (rate limit), rerun later",
  bridged: "Sent into a bridge, toward another chain",
};

/** What a label badge says, naming where the label came from. */
export function labelText(n: TraceNode): string | undefined {
  if (!n.label) return undefined;
  if (n.label.origin === "watchlist") return "Flagged";
  if (n.label.origin === "program") return `Program: ${n.label.name}`;
  return n.label.name;
}

export function nodeTone(n: TraceNode): { border: string; tag?: string } {
  if (n.isVictim) return { border: "var(--tone-victim)", tag: "Starting wallet" };
  switch (n.label?.labelType) {
    case "exchange":
      return { border: "var(--tone-exchange)", tag: n.label.name };
    case "bridge":
      return { border: "var(--tone-bridge)", tag: n.label.name };
    case "mixer":
      return { border: "var(--tone-mixer)", tag: n.label.name };
    case "drainer":
    case "phishing":
      return { border: "var(--tone-flagged)", tag: n.label.origin === "watchlist" ? "Flagged" : n.label.name };
    case "protocol":
      return { border: "var(--tone-neutral)", tag: n.label.name };
  }
  if (n.hints?.some((h) => h.category === "exchange_deposit")) return { border: "var(--tone-exchange)", tag: "Likely deposit" };
  if (n.stop === "busy_wallet") return { border: "var(--tone-neutral)", tag: "Busy wallet" };
  return { border: "var(--border)" };
}
