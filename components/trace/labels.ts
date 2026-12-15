import type { EvmStop, EvmTrace } from "@/lib/evm/types";
import type { BridgeHandoff, BridgeName, StopReason, TraceNode, TraceResult } from "@/lib/trace/types";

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

export const EVM_STOP_TEXT: Record<EvmStop, string> = {
  labeled: "Exchange: stops here",
  contract: "Smart contract (an app, DEX or bridge): not followed",
  hop_limit: "Hop limit reached",
  no_outflows: "Funds still here",
  busy_wallet: "High-activity address (likely a service), not followed",
  wallet_cap: "Not followed (trace size or time limit)",
  fetch_failed: "Couldn't fetch history, rerun later",
};

/** Bridge handoffs that arrived on Ethereum, with the details the Ethereum trace starts from. */
export function ethereumStarts(t: TraceResult) {
  return traceHandoffs(t)
    .filter(({ h }) => h.status === "confirmed" && h.dest?.chainId === 1 && /^0x[0-9a-fA-F]{40}$/.test(h.dest.address))
    .map(({ h }) => ({
      address: h.dest!.address.toLowerCase(),
      txHash: h.dest!.txHash,
      since: h.timestamp,
      sourceSignature: h.srcSignature,
    }));
}

export const BRIDGE_NAME: Record<BridgeName, string> = {
  wormhole: "Wormhole",
  debridge: "deBridge",
  mayan: "Mayan",
  cctp: "Circle CCTP",
  allbridge: "Allbridge",
  relay: "Relay",
  unknown: "a bridge",
};

/** Every bridge handoff in the trace with the wallet that sent it, oldest first. */
export function traceHandoffs(t: TraceResult): { from: TraceNode; h: BridgeHandoff }[] {
  return t.nodes
    .flatMap((from) => (from.bridgeOut ?? []).map((h) => ({ from, h })))
    .sort((a, b) => a.h.timestamp - b.h.timestamp);
}

/**
 * The summary numbers for a trace, across chains, shared by the page and the PDF. Bridge exits count as
 * transfers, and wallets and transfers followed on Ethereum count too; otherwise a trace that left Solana
 * through a bridge straight away would read "0 transfers, 0 wallets".
 */
export function traceCounts(t: TraceResult, evm: EvmTrace[] = []): { transfers: number; wallets: number; endpoints: number } {
  const handoffs = traceHandoffs(t);
  const followed = new Set(evm.map((et) => et.sourceSignature));
  const wallets = new Set<string>();
  for (const n of t.nodes) if (!n.isVictim) wallets.add(n.address);
  for (const { h } of handoffs) if (h.dest?.address) wallets.add(h.dest.address.toLowerCase());
  for (const et of evm) for (const n of et.nodes) wallets.add(n.address.toLowerCase());
  return {
    transfers: t.edges.length + handoffs.length + evm.reduce((s, et) => s + et.edges.length, 0),
    wallets: wallets.size,
    // A bridge exit is an endpoint until it's followed on Ethereum; then where those funds stopped is.
    endpoints:
      t.endpoints.length +
      handoffs.filter(({ h }) => !followed.has(h.srcSignature)).length +
      evm.reduce((s, et) => s + et.endpoints.length, 0),
  };
}

/**
 * What we can say about a handoff. "Arrived" only when a bridge API returned the destination transaction;
 * everything else is reported as what the bridge said, never as a verdict.
 */
export function handoffStatus(h: BridgeHandoff): string {
  if (h.status === "confirmed" && h.dest) return `Arrived on ${h.dest.chain}`;
  if (h.status === "refunded") return "The bridge reports this transfer was refunded";
  return "Bridged out, destination not confirmed yet";
}

/** The loss estimate's "to" for a bridge exit: there's no Solana recipient, only the bridge. */
export function bridgeLossTo(h: BridgeHandoff): string {
  return `bridge:${h.bridge}`;
}

/** "Base, via Mayan" / "another chain, via a bridge". */
export function handoffRoute(h: BridgeHandoff): string {
  return `${h.dest?.chain ?? "another chain"}, via ${BRIDGE_NAME[h.bridge]}`;
}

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
  if (n.stop === "bridged") return { border: "var(--tone-bridge)", tag: "Bridged out" };
  if (n.stop === "busy_wallet") return { border: "var(--tone-neutral)", tag: "Busy wallet" };
  return { border: "var(--border)" };
}
