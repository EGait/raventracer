"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Address } from "@/components/Address";
import { track } from "@/lib/analytics";
import { addressUrl } from "@/lib/bridges/chains";
import { etherscanAddress, type EvmNode, type EvmTrace } from "@/lib/evm/types";
import { shortAddress, solscanAccount, solscanTx } from "@/lib/solana";
import { formatAmount } from "@/lib/tokens";
import type { BridgeHandoff, TraceNode, TraceResult } from "@/lib/trace/types";
import { evmReceived } from "./EvmSection";
import { BRIDGE_NAME, EVM_STOP_TEXT, handoffStatus, labelText, nodeTone, STOP_TEXT } from "./labels";

const COL_W = 340;
const ROW_H = 80;
const NODE_H = 64;
/** Below this zoom the text gets hard to read, so the first view never starts smaller. */
const READABLE_ZOOM = 0.75;
/** Above this many arrows, amount labels show only on the selected wallet's path. */
const MAX_LABELED_EDGES = 18;
const NODE_W = 236;
const HEADER_Y = -64;

/** The mini-map draws plain SVG, which can't read CSS variables, so it gets fixed colors that work in both themes. */
const MINIMAP_COLOR: Record<string, string> = {
  "var(--tone-victim)": "#3b82f6",
  "var(--tone-exchange)": "#22c55e",
  "var(--tone-bridge)": "#a855f7",
  "var(--tone-mixer)": "#f59e0b",
  "var(--tone-flagged)": "#e5484d",
  "var(--tone-neutral)": "#7c828c",
  "var(--border)": "#7c828c",
};

const LEGEND: [string, string][] = [
  ["var(--tone-victim)", "Starting wallet"],
  ["var(--tone-exchange)", "Exchange / likely deposit"],
  ["var(--tone-bridge)", "Bridge / other chain"],
  ["var(--tone-flagged)", "Flagged"],
  ["var(--tone-neutral)", "Program or busy service"],
];

function receivedSummary(n: TraceNode): string {
  const parts = Object.entries(n.received).map(([mint, amt]) => formatAmount(amt, mint));
  if (parts.length <= 2) return parts.join(" + ");
  return `${parts.slice(0, 2).join(" + ")} +${parts.length - 2} more`;
}

/**
 * Where bridged funds landed (or were headed): one graph node per handoff, a column after the sender.
 * Handoffs with no known destination are merged per sender, bridge and token (`count` > 1), so a
 * wallet that bridged out 36 times shows one box, not a column of 36 "not known yet".
 */
type Dest = { id: string; from: string; hop: number; h: BridgeHandoff; count: number };

function bridgeDests(trace: TraceResult): Dest[] {
  const out: Dest[] = [];
  const open = new Map<string, Dest>();
  for (const n of trace.nodes) {
    for (const h of n.bridgeOut ?? []) {
      if (h.dest) {
        out.push({ id: `bridge:${h.srcSignature}:${n.address}`, from: n.address, hop: n.hop + 1, h, count: 1 });
        continue;
      }
      const key = `${n.address}|${h.bridge}|${h.mint}`;
      const g = open.get(key);
      if (g) {
        g.h = { ...g.h, amount: g.h.amount + h.amount };
        g.count++;
      } else {
        const d = { id: `bridge:${h.srcSignature}:${n.address}`, from: n.address, hop: n.hop + 1, h, count: 1 };
        open.set(key, d);
        out.push(d);
      }
    }
  }
  return out;
}

/** Ethereum addresses after a bridge destination: columns continue from the destination node. */
type EvmItem = { id: string; hop: number; n: EvmNode; t: EvmTrace; dest: Dest };
type EvmLink = { id: string; source: string; target: string; text: string; tone: string };

const evmTone = (n: EvmNode) =>
  n.label?.kind === "exchange" ? "var(--tone-exchange)" : n.label?.kind === "contract" ? "var(--tone-neutral)" : "var(--border)";

function evmGraph(dests: Dest[], evm: EvmTrace[]): { items: EvmItem[]; links: EvmLink[] } {
  const items: EvmItem[] = [];
  const links: EvmLink[] = [];
  for (const d of dests) {
    const t = evm.find((x) => x.sourceSignature === d.h.srcSignature && x.start === d.h.dest?.address.toLowerCase());
    if (!t) continue;
    const idOf = (a: string) => (a === t.start ? d.id : `evm:${d.id}:${a}`);
    for (const n of t.nodes) if (n.hop > 0) items.push({ id: idOf(n.address), hop: d.hop + n.hop, n, t, dest: d });
    const byAddr = new Map(t.nodes.map((n) => [n.address, n]));
    const agg = new Map<string, { from: string; to: string; amount: number; symbol: string }>();
    for (const e of t.edges) {
      const k = `${e.from}|${e.to}|${e.token}`;
      const a = agg.get(k) ?? { from: e.from, to: e.to, amount: 0, symbol: e.symbol };
      a.amount += e.amount;
      agg.set(k, a);
    }
    for (const [k, a] of agg) {
      const target = byAddr.get(a.to);
      links.push({
        id: `evm:${d.id}:${k}`,
        source: idOf(a.from),
        target: idOf(a.to),
        text: `${a.amount.toLocaleString("en-US", { maximumFractionDigits: a.amount < 1 ? 6 : 2 })} ${a.symbol}`,
        tone: target ? evmTone(target) : "var(--border)",
      });
    }
  }
  return { items, links };
}

/** Places each hop in its own column and orders wallets by where their funds came from, to cut crossing lines. */
function layout(trace: TraceResult, dests: Dest[], evmItems: EvmItem[], evmLinks: EvmLink[]) {
  const items = [
    ...trace.nodes.map((n) => ({ id: n.address, hop: n.hop })),
    ...dests.map((d) => ({ id: d.id, hop: d.hop })),
    ...evmItems.map((it) => ({ id: it.id, hop: it.hop })),
  ];
  const byHop = new Map<number, { id: string; hop: number }[]>();
  for (const it of items) byHop.set(it.hop, [...(byHop.get(it.hop) ?? []), it]);
  const parents = new Map<string, string[]>();
  for (const e of trace.edges) parents.set(e.to, [...(parents.get(e.to) ?? []), e.from]);
  for (const d of dests) parents.set(d.id, [d.from]);
  for (const l of evmLinks) parents.set(l.target, [...(parents.get(l.target) ?? []), l.source]);

  const row = new Map<string, number>();
  const hops = [...byHop.keys()].sort((a, b) => a - b);
  for (const h of hops) {
    const col = byHop.get(h)!;
    const score = (id: string) => {
      const ps = (parents.get(id) ?? []).map((p) => row.get(p)).filter((r): r is number => r !== undefined);
      return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
    };
    col.sort((a, b) => score(a.id) - score(b.id));
    col.forEach((it, i) => row.set(it.id, i));
  }
  const tallest = Math.max(...[...byHop.values()].map((v) => v.length));
  const pos = new Map<string, { x: number; y: number }>();
  for (const [h, col] of byHop) {
    const offset = ((tallest - col.length) * ROW_H) / 2;
    col.forEach((it, i) => pos.set(it.id, { x: h * COL_W, y: offset + i * ROW_H }));
  }
  return { pos, hops, tallest, parents };
}

/**
 * Every wallet on the way from the victim to `address`, and the edges between them. Only forward transfers
 * (to a later hop) count, so money sent back to the victim doesn't light up unrelated branches.
 */
function pathTo(address: string, trace: TraceResult, hopOf: (a: string) => number) {
  const nodes = new Set<string>([address]);
  const edges = new Set<string>();
  const queue = [address];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of trace.edges) {
      if (e.to !== cur || hopOf(e.from) >= hopOf(e.to)) continue;
      edges.add(`${e.from}|${e.to}`);
      if (!nodes.has(e.from)) {
        nodes.add(e.from);
        queue.push(e.from);
      }
    }
  }
  // Also light up where the selected wallet sent funds next.
  for (const e of trace.edges)
    if (e.from === address && hopOf(e.to) > hopOf(e.from)) {
      edges.add(`${e.from}|${e.to}`);
      nodes.add(e.to);
    }
  return { nodes, edges };
}

function Graph({ trace, evm, expanded }: { trace: TraceResult; evm: EvmTrace[]; expanded: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const { fitView, getZoom, setViewport } = useReactFlow();
  const dests = useMemo(() => bridgeDests(trace), [trace]);
  const destById = useMemo(() => new Map(dests.map((d) => [d.id, d])), [dests]);
  const { items: evmItems, links: evmLinks } = useMemo(() => evmGraph(dests, evm), [dests, evm]);
  const evmById = useMemo(() => new Map(evmItems.map((it) => [it.id, it])), [evmItems]);
  const { pos, hops } = useMemo(() => layout(trace, dests, evmItems, evmLinks), [trace, dests, evmItems, evmLinks]);
  const wrap = useRef<HTMLDivElement>(null);
  const perHop = useMemo(() => {
    const c = new Map<number, number>();
    for (const n of trace.nodes) c.set(n.hop, (c.get(n.hop) ?? 0) + 1);
    return c;
  }, [trace]);
  const exitsPerHop = useMemo(() => {
    const c = new Map<number, number>();
    for (const d of dests) c.set(d.hop, (c.get(d.hop) ?? 0) + 1);
    return c;
  }, [dests]);
  const evmPerHop = useMemo(() => {
    const c = new Map<number, number>();
    for (const it of evmItems) c.set(it.hop, (c.get(it.hop) ?? 0) + 1);
    return c;
  }, [evmItems]);
  const byAddr = useMemo(() => new Map(trace.nodes.map((n) => [n.address, n])), [trace]);
  const path = useMemo(() => {
    if (!selected) return null;
    const evmSel = evmById.get(selected);
    const dest = evmSel?.dest ?? destById.get(selected);
    const p = pathTo(dest ? dest.from : selected, trace, (a) => byAddr.get(a)?.hop ?? 0);
    // A selected wallet lights up its bridge exits; a selected destination lights up the path to it,
    // and everything it led to on Ethereum.
    for (const d of dests) {
      if (d.from === selected || d.id === selected || d === dest) {
        p.nodes.add(d.id);
        p.edges.add(`${d.from}|${d.id}`);
      }
    }
    if (dest) {
      for (const it of evmItems) if (it.dest === dest) p.nodes.add(it.id);
      for (const l of evmLinks) if (p.nodes.has(l.source) && p.nodes.has(l.target)) p.edges.add(l.id);
    }
    return p;
  }, [selected, trace, byAddr, dests, destById, evmById, evmItems, evmLinks]);

  /** Fit everything if it stays readable; otherwise start at a readable zoom from the top-left (the victim's side). */
  const readableView = useCallback(async () => {
    await fitView({ padding: 0.15, maxZoom: 1 });
    if (getZoom() < READABLE_ZOOM) {
      // Start from the top so the column headings are in view, centred if the columns fit across; drag for the rest.
      const graphW = ((hops.length - 1) * COL_W + NODE_W) * READABLE_ZOOM;
      const boxW = wrap.current?.clientWidth ?? 0;
      const x = Math.max(40, (boxW - graphW) / 2);
      await setViewport({ x, y: 24 - HEADER_Y * READABLE_ZOOM, zoom: READABLE_ZOOM }, { duration: 300 });
    }
  }, [fitView, getZoom, setViewport, hops.length]);

  // Re-frame on first load and whenever full screen opens or closes.
  useEffect(() => {
    const t = setTimeout(() => void readableView(), 60);
    return () => clearTimeout(t);
  }, [readableView, expanded]);

  const nodes: Node[] = useMemo(() => {
    const headers: Node[] = hops.map((h) => ({
      id: `header-${h}`,
      position: { x: h * COL_W, y: HEADER_Y },
      data: {
        label:
          h === 0
            ? "Start"
            : [
                `Hop ${h}`,
                perHop.get(h) && `${perHop.get(h)} wallet${perHop.get(h) === 1 ? "" : "s"}`,
                exitsPerHop.get(h) && `${exitsPerHop.get(h)} bridged`,
                evmPerHop.get(h) && `${evmPerHop.get(h)} on Ethereum`,
              ]
                .filter(Boolean)
                .join(" · "),
      },
      draggable: false,
      selectable: false,
      connectable: false,
      className: "rt-header",
      style: {
        width: NODE_W,
        background: "transparent",
        border: "none",
        boxShadow: "none",
        color: "var(--muted)",
        fontSize: 12,
        fontWeight: 600,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        pointerEvents: "none",
      },
    }));
    const wallets: Node[] = trace.nodes.map((n) => {
      const tone = nodeTone(n);
      const dim = path && !path.nodes.has(n.address);
      const isSel = selected === n.address;
      return {
        id: n.address,
        position: pos.get(n.address)!,
        data: {
          label: (
            <div className="flex h-full flex-col justify-center text-left leading-tight">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[13px] font-medium">{shortAddress(n.address)}</span>
                {tone.tag && (
                  <span
                    className="truncate rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                    style={{
                      color: tone.border,
                      background: `color-mix(in srgb, ${tone.border} 14%, transparent)`,
                    }}
                  >
                    {tone.tag}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                <span className="truncate font-medium text-foreground/80">
                  {n.isVictim ? "Funds left from here" : receivedSummary(n)}
                </span>
                {n.stop && !n.isVictim && (
                  <span className="shrink-0" title={STOP_TEXT[n.stop]}>
                    {n.stop === "no_outflows" ? "still here" : "end"}
                  </span>
                )}
              </div>
            </div>
          ),
        },
        draggable: false,
        connectable: false,
        style: {
          background: n.isVictim ? `color-mix(in srgb, ${tone.border} 8%, var(--surface))` : "var(--surface)",
          color: "var(--foreground)",
          border: `1px solid ${isSel ? tone.border : "var(--border)"}`,
          borderLeft: `4px solid ${tone.border === "var(--border)" ? "var(--tone-neutral)" : tone.border}`,
          boxShadow: isSel
            ? `0 0 0 3px color-mix(in srgb, ${tone.border} 30%, transparent)`
            : "0 1px 2px rgba(0,0,0,0.06), 0 2px 8px rgba(0,0,0,0.04)",
          borderRadius: 10,
          width: NODE_W,
          height: NODE_H,
          padding: "0 12px",
          opacity: dim ? 0.25 : 1,
          cursor: "pointer",
          transition: "opacity 150ms, box-shadow 150ms",
        },
        sourcePosition: "right" as Node["sourcePosition"],
        targetPosition: "left" as Node["targetPosition"],
      };
    });
    const bridged: Node[] = dests.map((d) => {
      const tone = "var(--tone-bridge)";
      const dim = path && !path.nodes.has(d.id);
      const isSel = selected === d.id;
      return {
        id: d.id,
        position: pos.get(d.id)!,
        data: {
          label: (
            <div className="flex h-full flex-col justify-center text-left leading-tight">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[13px] font-medium">
                  {d.h.dest ? shortAddress(d.h.dest.address) : d.count > 1 ? `${BRIDGE_NAME[d.h.bridge]} · ${d.count} transfers` : "Not known yet"}
                </span>
                <span
                  className="truncate rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                  style={{ color: tone, background: `color-mix(in srgb, ${tone} 14%, transparent)` }}
                >
                  {d.h.dest?.chain ?? "Other chain"}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                <span className="truncate font-medium text-foreground/80">{formatAmount(d.h.amount, d.h.mint)}</span>
                <span className="shrink-0" title={handoffStatus(d.h)}>
                  {d.h.status === "confirmed" ? "arrived" : d.h.status === "refunded" ? "refunded" : "not confirmed"}
                </span>
              </div>
            </div>
          ),
        },
        draggable: false,
        connectable: false,
        // Hide the outgoing handle unless the funds were followed further on Ethereum.
        className: evmItems.some((it) => it.dest === d) ? undefined : "rt-dest",
        style: {
          background: "var(--surface)",
          color: "var(--foreground)",
          border: `1px dashed ${isSel ? tone : "var(--border)"}`,
          borderLeft: `4px solid ${tone}`,
          boxShadow: isSel ? `0 0 0 3px color-mix(in srgb, ${tone} 30%, transparent)` : "none",
          borderRadius: 10,
          width: NODE_W,
          height: NODE_H,
          padding: "0 12px",
          opacity: dim ? 0.25 : 1,
          cursor: "pointer",
          transition: "opacity 150ms, box-shadow 150ms",
        },
        sourcePosition: "right" as Node["sourcePosition"],
        targetPosition: "left" as Node["targetPosition"],
      };
    });
    const onEthereum: Node[] = evmItems.map((it) => {
      const tone = evmTone(it.n);
      const dim = path && !path.nodes.has(it.id);
      const isSel = selected === it.id;
      return {
        id: it.id,
        position: pos.get(it.id)!,
        // An end point has nothing leaving it, so its outgoing handle is hidden.
        className: it.n.stop ? "rt-dest" : undefined,
        data: {
          label: (
            <div className="flex h-full flex-col justify-center text-left leading-tight">
              <div className="flex items-center justify-between gap-2">
                <span className="shrink-0 whitespace-nowrap font-mono text-[13px] font-medium">{shortAddress(it.n.address)}</span>
                <span
                  className="truncate rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                  style={{
                    color: tone === "var(--border)" ? "var(--tone-bridge)" : tone,
                    background: `color-mix(in srgb, ${tone === "var(--border)" ? "var(--tone-bridge)" : tone} 14%, transparent)`,
                  }}
                  title={it.n.label?.name}
                >
                  {it.n.label?.name ?? "Ethereum"}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted">
                <span className="truncate font-medium text-foreground/80">{evmReceived(it.n, it.t)}</span>
                {it.n.stop && (
                  <span className="shrink-0" title={EVM_STOP_TEXT[it.n.stop]}>
                    {it.n.stop === "no_outflows" ? "still here" : "end"}
                  </span>
                )}
              </div>
            </div>
          ),
        },
        draggable: false,
        connectable: false,
        style: {
          background: "var(--surface)",
          color: "var(--foreground)",
          border: `1px solid ${isSel ? "var(--tone-bridge)" : "var(--border)"}`,
          borderLeft: `4px solid ${tone === "var(--border)" ? "var(--tone-neutral)" : tone}`,
          boxShadow: isSel ? "0 0 0 3px color-mix(in srgb, var(--tone-bridge) 30%, transparent)" : "none",
          borderRadius: 10,
          width: NODE_W,
          height: NODE_H,
          padding: "0 12px",
          opacity: dim ? 0.25 : 1,
          cursor: "pointer",
          transition: "opacity 150ms, box-shadow 150ms",
        },
        sourcePosition: "right" as Node["sourcePosition"],
        targetPosition: "left" as Node["targetPosition"],
      };
    });
    return [...headers, ...wallets, ...bridged, ...onEthereum];
  }, [trace, pos, hops, path, selected, perHop, exitsPerHop, evmPerHop, dests, evmItems]);

  const edges: Edge[] = useMemo(() => {
    // Collapse repeated transfers between the same pair and token into one edge.
    const agg = new Map<
      string,
      {
        from: string;
        to: string;
        mint: string;
        amount: number;
        count: number;
        nft: boolean;
      }
    >();
    for (const e of trace.edges) {
      const k = `${e.from}|${e.to}|${e.mint}`;
      const a = agg.get(k) ?? {
        from: e.from,
        to: e.to,
        mint: e.mint,
        amount: 0,
        count: 0,
        nft: e.kind === "NFT",
      };
      a.amount += e.amount;
      a.count++;
      agg.set(k, a);
    }
    const labelAll = agg.size <= MAX_LABELED_EDGES;
    const hopOf = (a: string) => byAddr.get(a)?.hop ?? 0;
    const flowEdges: Edge[] = [...agg.entries()].flatMap(([k, a]) => {
      // Funds going back to an earlier column (e.g. returned to the victim) only draw for the selected wallet.
      const backwards = hopOf(a.to) <= hopOf(a.from);
      if (backwards && selected !== a.from && selected !== a.to) return [];
      const on = path?.edges.has(`${a.from}|${a.to}`) || (backwards && !!selected);
      const dim = path && !on;
      const target = byAddr.get(a.to);
      const toneOf = target ? nodeTone(target).border : "var(--border)";
      // Lines take the colour of where the money landed when that's notable (exchange, bridge, flagged).
      const notable = toneOf !== "var(--border)" && toneOf !== "var(--tone-neutral)";
      const color = on ? "var(--accent)" : notable ? toneOf : "var(--tone-neutral)";
      const text = a.nft
        ? `NFT${a.count > 1 ? ` ×${a.count}` : ""}`
        : `${formatAmount(a.amount, a.mint)}${a.count > 1 ? ` (${a.count}×)` : ""}`;
      return [
        {
          id: k,
          source: a.from,
          target: a.to,
          type: "smoothstep",
          pathOptions: { borderRadius: 14 },
          label: labelAll || on ? text : undefined,
          labelStyle: {
            fill: "var(--foreground)",
            fontSize: 11,
            fontWeight: 500,
          },
          labelBgStyle: { fill: "var(--background)", fillOpacity: 0.9 },
          labelBgPadding: [6, 3] as [number, number],
          labelBgBorderRadius: 4,
          style: {
            stroke: color,
            strokeWidth: on ? 2.5 : 1.5,
            strokeDasharray: backwards ? "5 5" : undefined,
            opacity: dim ? 0.1 : on ? 1 : notable ? 0.85 : 0.45,
          },
          labelShowBg: true,
          zIndex: on ? 10 : 0,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color,
            width: 14,
            height: 14,
          },
        },
      ];
    });
    // Bridge exits: a dashed line to the other chain, named after the bridge.
    const bridgeEdges: Edge[] = dests.map((d) => {
      const on = path?.edges.has(`${d.from}|${d.id}`);
      const color = on ? "var(--accent)" : "var(--tone-bridge)";
      return {
        id: `edge:${d.id}`,
        source: d.from,
        target: d.id,
        type: "smoothstep",
        pathOptions: { borderRadius: 14 },
        // The amount is on the destination node; the short gap between columns fits only the bridge's name.
        label: BRIDGE_NAME[d.h.bridge],
        labelStyle: { fill: "var(--foreground)", fontSize: 11, fontWeight: 500 },
        labelBgStyle: { fill: "var(--background)", fillOpacity: 0.9 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        labelShowBg: true,
        style: { stroke: color, strokeWidth: on ? 2.5 : 1.5, strokeDasharray: "6 4", opacity: path && !on ? 0.1 : 0.9 },
        zIndex: on ? 10 : 0,
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      };
    });
    const ethEdges: Edge[] = evmLinks.map((l) => {
      const on = path?.edges.has(l.id);
      const notable = l.tone !== "var(--border)" && l.tone !== "var(--tone-neutral)";
      const color = on ? "var(--accent)" : notable ? l.tone : "var(--tone-neutral)";
      return {
        id: l.id,
        source: l.source,
        target: l.target,
        type: "smoothstep",
        pathOptions: { borderRadius: 14 },
        label: evmLinks.length <= MAX_LABELED_EDGES || on ? l.text : undefined,
        labelStyle: { fill: "var(--foreground)", fontSize: 11, fontWeight: 500 },
        labelBgStyle: { fill: "var(--background)", fillOpacity: 0.9 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 4,
        labelShowBg: true,
        style: { stroke: color, strokeWidth: on ? 2.5 : 1.5, opacity: path && !on ? 0.1 : notable ? 0.85 : 0.6 },
        zIndex: on ? 10 : 0,
        markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
      };
    });
    return [...flowEdges, ...bridgeEdges, ...ethEdges];
  }, [trace, path, byAddr, selected, dests, evmLinks]);

  const onNodeClick = useCallback((_: unknown, node: Node) => {
    if (!node.id.startsWith("header-")) setSelected((s) => (s === node.id ? null : node.id));
  }, []);

  const sel = selected ? byAddr.get(selected) : undefined;
  const selDest = selected ? destById.get(selected) : undefined;
  const selEvm = selected ? evmById.get(selected) : undefined;
  const selSince = selected
    ? Math.min(...trace.edges.filter((e) => e.to === selected).map((e) => e.timestamp))
    : undefined;

  return (
    <div ref={wrap} className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodeClick={onNodeClick}
        onPaneClick={() => setSelected(null)}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        minZoom={0.15}
        maxZoom={2}
        nodesConnectable={false}
        nodesDraggable={false}
        // Inline, the mouse wheel scrolls the page as usual; drag to move around, pinch or +/- to zoom.
        // Full screen, the wheel (or trackpad) moves around the graph and ctrl/pinch zooms.
        panOnDrag
        panOnScroll={expanded}
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick
        preventScrolling={expanded}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="var(--border)" gap={22} size={1.2} />
        <Controls showInteractive={false} fitViewOptions={{ padding: 0.15, maxZoom: 1, duration: 300 }} />
        {expanded && trace.nodes.length > 12 && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) =>
              n.id.startsWith("header-")
                ? "transparent"
                : destById.has(n.id)
                  ? MINIMAP_COLOR["var(--tone-bridge)"]
                  : evmById.has(n.id)
                    ? (MINIMAP_COLOR[evmTone(evmById.get(n.id)!.n)] ?? "#7c828c")
                  : (MINIMAP_COLOR[nodeTone(byAddr.get(n.id)!).border] ?? "#7c828c")
            }
            nodeBorderRadius={6}
            bgColor="var(--surface)"
            maskColor="rgba(127,127,127,0.12)"
            style={{ border: "1px solid var(--border)", borderRadius: 8 }}
          />
        )}
        {selDest && (
          <Panel position="top-right">
            <BridgePanel d={selDest} onClose={() => setSelected(null)} />
          </Panel>
        )}
        {selEvm && (
          <Panel position="top-right">
            <EvmPanel it={selEvm} onClose={() => setSelected(null)} />
          </Panel>
        )}
        {sel && (
          <Panel position="top-right">
            <div className="w-72 max-w-[80vw] rounded-lg border border-border bg-surface p-4 text-sm shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{sel.isVictim ? "Starting wallet" : `Hop ${sel.hop}`}</p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-muted hover:text-foreground"
                  aria-label="Close details"
                >
                  ✕
                </button>
              </div>
              <div className="mt-2">
                <Address address={sel.address} chars={6} />
              </div>
              {sel.label && (
                <p className="mt-2" style={{ color: nodeTone(sel).border }}>
                  {labelText(sel)}
                </p>
              )}
              {sel.hints?.map((h) => (
                <p key={h.category} className="mt-2 text-muted">
                  Raven Tracer pattern: {h.text}
                </p>
              ))}
              {!sel.isVictim && Object.keys(sel.received).length > 0 && (
                <p className="mt-2">
                  <span className="text-muted">Received: </span>
                  {Object.entries(sel.received)
                    .map(([m, a]) => formatAmount(a, m))
                    .join(", ")}
                </p>
              )}
              {sel.stop && !sel.isVictim && <p className="mt-2 text-muted">{STOP_TEXT[sel.stop]}</p>}
              <div className="mt-3 flex flex-wrap gap-3 text-xs">
                <a
                  href={solscanAccount(sel.address)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-accent hover:underline"
                >
                  Open in Solscan ↗
                </a>
                {!sel.isVictim && selSince && Number.isFinite(selSince) && (
                  <Link
                    href={`/trace/${sel.address}?since=${selSince}`}
                    onClick={() => track("trace_start", { source: "graph", has_date: true })}
                    className="text-accent hover:underline">
                    Trace from this wallet →
                  </Link>
                )}
              </div>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

/** Details for a bridge destination: what was sent, where the bridge says it went, and how we know. */
function BridgePanel({ d, onClose }: { d: Dest; onClose: () => void }) {
  const { h } = d;
  return (
    <div className="w-72 max-w-[80vw] rounded-lg border border-border bg-surface p-4 text-sm shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">
          {BRIDGE_NAME[h.bridge]} → {h.dest?.chain ?? "another chain"}
        </p>
        <button type="button" onClick={onClose} className="text-muted hover:text-foreground" aria-label="Close details">
          ✕
        </button>
      </div>
      <p className="mt-2" style={{ color: "var(--tone-bridge)" }}>
        {handoffStatus(h)}
      </p>
      {h.dest && (
        <div className="mt-2">
          <p className="text-muted">{h.status === "confirmed" ? "Received by" : "Headed to"}</p>
          <Address address={h.dest.address} chars={6} href={addressUrl(h.dest.chain, h.dest.address) ?? null} />
        </div>
      )}
      <p className="mt-2">
        <span className="text-muted">Sent from Solana: </span>
        {formatAmount(h.amount, h.mint)}
      </p>
      {h.resolvedBy && <p className="mt-2 text-muted">Looked up via {h.resolvedBy}</p>}
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        <a href={solscanTx(h.srcSignature)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Bridge transaction on Solscan ↗
        </a>
        {h.explorerUrl && (
          <a href={h.explorerUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">
            Destination transaction ↗
          </a>
        )}
      </div>
    </div>
  );
}

/** Details for an address reached on Ethereum after a bridge. */
function EvmPanel({ it, onClose }: { it: EvmItem; onClose: () => void }) {
  const { n, t } = it;
  return (
    <div className="w-72 max-w-[80vw] rounded-lg border border-border bg-surface p-4 text-sm shadow-lg">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">On Ethereum · hop {n.hop} after the bridge</p>
        <button type="button" onClick={onClose} className="text-muted hover:text-foreground" aria-label="Close details">
          ✕
        </button>
      </div>
      <div className="mt-2">
        <Address address={n.address} chars={6} href={etherscanAddress(n.address)} />
      </div>
      {n.label && (
        <p className="mt-2" style={{ color: n.label.kind === "exchange" ? "var(--tone-exchange)" : undefined }}>
          {n.label.name}
          {n.label.source === "Blockscout" && <span className="text-muted"> (Blockscout tag)</span>}
        </p>
      )}
      <p className="mt-2">
        <span className="text-muted">Received: </span>
        {evmReceived(n, t)}
      </p>
      {n.stop && <p className="mt-2 text-muted">{EVM_STOP_TEXT[n.stop]}</p>}
      <div className="mt-3 text-xs">
        <a href={etherscanAddress(n.address)} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Open in Etherscan ↗
        </a>
      </div>
    </div>
  );
}

/** Buttons above the canvas, so they never cover the graph. */
function Toolbar({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { fitView } = useReactFlow();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 py-2">
      <button
        type="button"
        onClick={onToggle}
        className="rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium hover:border-accent"
      >
        {expanded ? "✕ Close full screen" : "⤢ Full screen"}
      </button>
      <button
        type="button"
        onClick={() => void fitView({ padding: 0.15, maxZoom: 1, duration: 300 })}
        className="rounded-md border border-border bg-background px-3 py-1.5 text-sm hover:border-accent"
      >
        Show everything
      </button>
      <span className="ml-auto hidden text-xs text-muted sm:inline">
        {expanded
          ? "Scroll or drag to move · pinch or ctrl + scroll to zoom · Esc to close"
          : "Drag to move · + / − or pinch to zoom · click a wallet for details"}
      </span>
    </div>
  );
}

export function FlowGraph({ trace, evm = [] }: { trace: TraceResult; evm?: EvmTrace[] }) {
  const [expanded, setExpanded] = useState(false);
  const tallest = useMemo(() => {
    const counts = new Map<number, number>();
    for (const n of trace.nodes) counts.set(n.hop, (counts.get(n.hop) ?? 0) + 1);
    return Math.max(...counts.values());
  }, [trace]);
  const height = Math.min(760, Math.max(440, tallest * ROW_H * READABLE_ZOOM + 140));

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [expanded]);

  return (
    <div>
      <ReactFlowProvider>
        <div
          className={
            expanded
              ? "fixed inset-0 z-50 flex flex-col bg-background"
              : "flex flex-col overflow-hidden rounded-lg border border-border bg-background"
          }
          style={expanded ? undefined : { height }}
        >
          <Toolbar expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
          <div className="min-h-0 flex-1">
            <Graph trace={trace} evm={evm} expanded={expanded} />
          </div>
        </div>
      </ReactFlowProvider>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        {LEGEND.map(([color, text]) => (
          <span key={text} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-1 rounded-full" style={{ background: color }} />
            {text}
          </span>
        ))}
        <span>Dashed lines: funds sent into a bridge, toward another chain, or sent back to an earlier wallet (shown when you click it).</span>
      </div>
    </div>
  );
}
