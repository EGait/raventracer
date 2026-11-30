"use client";

import "@xyflow/react/dist/style.css";
import { Background, Controls, MarkerType, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { useMemo } from "react";
import { shortAddress } from "@/lib/solana";
import { formatAmount } from "@/lib/tokens";
import type { TraceResult } from "@/lib/trace/types";
import { nodeTone } from "./labels";

const COL_W = 340;
const ROW_H = 64;

export function FlowGraph({ trace }: { trace: TraceResult }) {
  const { nodes, edges, height } = useMemo(() => {
    const byHop = new Map<number, string[]>();
    for (const n of trace.nodes) byHop.set(n.hop, [...(byHop.get(n.hop) ?? []), n.address]);
    const tallest = Math.max(...[...byHop.values()].map((v) => v.length));

    const nodes: Node[] = trace.nodes.map((n) => {
      const col = byHop.get(n.hop)!;
      const row = col.indexOf(n.address);
      const offset = ((tallest - col.length) * ROW_H) / 2;
      const tone = nodeTone(n);
      return {
        id: n.address,
        position: { x: n.hop * COL_W, y: offset + row * ROW_H },
        data: {
          label: (
            <div className="text-left">
              <div className="font-mono text-xs">{shortAddress(n.address)}</div>
              {tone.tag && <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: tone.border }}>{tone.tag}</div>}
            </div>
          ),
        },
        style: {
          background: "var(--surface)",
          color: "var(--foreground)",
          border: `1.5px solid ${tone.border}`,
          borderRadius: 8,
          width: 170,
          padding: "6px 10px",
        },
        sourcePosition: "right" as Node["sourcePosition"],
        targetPosition: "left" as Node["targetPosition"],
      };
    });

    // Collapse repeated transfers between the same pair and token into one edge.
    const agg = new Map<string, { from: string; to: string; mint: string; amount: number; count: number; nft: boolean }>();
    for (const e of trace.edges) {
      const k = `${e.from}|${e.to}|${e.mint}`;
      const a = agg.get(k) ?? { from: e.from, to: e.to, mint: e.mint, amount: 0, count: 0, nft: e.kind === "NFT" };
      a.amount += e.amount;
      a.count++;
      agg.set(k, a);
    }
    const edges: Edge[] = [...agg.entries()].map(([k, a]) => ({
      id: k,
      source: a.from,
      target: a.to,
      label: a.nft ? `NFT${a.count > 1 ? ` ×${a.count}` : ""}` : `${formatAmount(a.amount, a.mint)}${a.count > 1 ? ` (${a.count})` : ""}`,
      labelStyle: { fill: "var(--foreground)", fontSize: 10 },
      labelBgStyle: { fill: "var(--background)" },
      style: { stroke: "var(--accent)", strokeWidth: 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color: "var(--accent)" },
    }));
    const height = Math.min(760, Math.max(380, tallest * ROW_H * 0.75 + 120));
    return { nodes, edges, height };
  }, [trace]);

  return (
    <div className="rounded-lg border border-border bg-background" style={{ height }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ minZoom: 0.7, maxZoom: 1.2 }}
        minZoom={0.2}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="var(--border)" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
