import type { TraceEdge, TraceNode } from "./types";

/**
 * Behavior rules: patterns Raven Tracer spots in rows the trace already fetched, so they cost no API calls.
 * Each rule adds a hint ("looks like"), never a label or a verdict.
 */
export function applyRules(nodes: Map<string, TraceNode>, edges: TraceEdge[]): void {
  exchangeDeposit(nodes, edges);
}

/**
 * Exchange deposit address: an unlabeled wallet that sent everything it passed on to one known exchange.
 * Exchanges give each customer their own deposit address and sweep it into a hot wallet, so this wallet is
 * the one to name in a freeze request: it points at a single customer account.
 */
function exchangeDeposit(nodes: Map<string, TraceNode>, edges: TraceEdge[]): void {
  const outgoing = new Map<string, TraceEdge[]>();
  for (const e of edges) outgoing.set(e.from, [...(outgoing.get(e.from) ?? []), e]);

  for (const [addr, outs] of outgoing) {
    const node = nodes.get(addr);
    if (!node || node.isVictim || node.label) continue;
    const exchanges = new Set<string>();
    let allToExchange = true;
    for (const e of outs) {
      const to = nodes.get(e.to)?.label;
      if (to?.labelType !== "exchange") {
        allToExchange = false;
        break;
      }
      exchanges.add(to.name);
    }
    if (!allToExchange || exchanges.size !== 1) continue;
    const [name] = exchanges;
    (node.hints ??= []).push({
      source: "rules",
      category: "exchange_deposit",
      text: `Looks like a deposit address at ${name}: everything it passed on went to ${name}.`,
      evidence: [...new Set(outs.map((e) => e.signature))],
    });
  }
}
