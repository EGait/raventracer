"use client";

import { useEffect, useMemo, useState } from "react";
import { Address } from "@/components/Address";
import { etherscanAddress, etherscanTx, type EvmNode, type EvmTrace } from "@/lib/evm/types";
import type { TraceResult } from "@/lib/trace/types";
import { BRIDGE_NAME, ethereumStarts, EVM_STOP_TEXT, traceHandoffs } from "./labels";

export type EvmState = { status: "idle" } | { status: "loading" } | { status: "error" } | { status: "done"; traces: EvmTrace[] };

function fmtTime(ts: number) {
  return new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 6 : 2 });

/** "500 USDC + 0.2 ETH", using the symbols seen in the trace. */
export function evmReceived(n: EvmNode, t: EvmTrace): string {
  const sym = new Map(t.followed.map((f) => [f.token, f.symbol]));
  for (const e of t.edges) sym.set(e.token, e.symbol);
  return Object.entries(n.received)
    .map(([token, amt]) => `${fmt(amt)} ${sym.get(token) ?? "token"}`)
    .join(" + ");
}

/** Follows the trace's Ethereum handoffs once, after the Solana trace has finished. */
export function useEvmTraces(trace: TraceResult): EvmState {
  const starts = useMemo(() => ethereumStarts(trace), [trace]);
  const [state, setState] = useState<EvmState>({ status: starts.length ? "loading" : "idle" });
  useEffect(() => {
    if (!starts.length) return;
    const ctrl = new AbortController();
    fetch("/api/trace/evm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ starts }),
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        const body = (await r.json()) as { traces: EvmTrace[] };
        setState({ status: "done", traces: body.traces });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState({ status: "error" });
      });
    return () => ctrl.abort();
  }, [starts]);
  return state;
}

function EvmLabelText({ n }: { n: EvmNode }) {
  if (!n.label) return <span className="text-muted">Unlabeled</span>;
  const color = n.label.kind === "exchange" ? "var(--tone-exchange)" : "var(--tone-neutral)";
  return (
    <span style={{ color }}>
      {n.label.name}
      {n.label.source === "Blockscout" && <span className="text-muted"> (Blockscout tag)</span>}
    </span>
  );
}

function OneTrace({ t, bridge }: { t: EvmTrace; bridge?: string }) {
  const exchanges = t.endpoints.filter((n) => n.label?.kind === "exchange");
  return (
    <div className="mt-4 rounded-lg border border-border bg-surface p-4">
      <p className="text-sm">
        <span className="text-muted">From </span>
        <Address address={t.start} chars={6} href={etherscanAddress(t.start)} />
        <span className="text-muted">
          {" "}
          {bridge ? `(where ${bridge} delivered it)` : ""}, following {t.followed.map((f) => f.symbol).join(" and ") || "the bridged funds"}
        </span>
      </p>

      {exchanges.length > 0 && (
        <div className="mt-3 rounded-lg border border-ok/40 bg-ok/5 p-3 text-sm">
          <p className="font-semibold text-ok">Reached an exchange on Ethereum</p>
          <ul className="mt-1 space-y-1">
            {exchanges.map((n) => (
              <li key={n.address}>
                <span className="font-semibold">{n.label!.name}</span>:{" "}
                <Address address={n.address} chars={6} href={etherscanAddress(n.address)} /> received {evmReceived(n, t)}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted">
            Report it to that exchange with this page and the transaction links below. The name is a public Blockscout tag:
            check it before relying on it.
          </p>
        </div>
      )}

      {t.edges.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          {t.endpoints[0]?.stop === "fetch_failed"
            ? "Couldn't read this address's history right now. Try again in a minute."
            : "No traced funds have moved on from this address yet."}
        </p>
      ) : (
        <>
          <ol className="mt-3 space-y-2">
            {t.edges.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-background px-3 py-2 text-sm">
                <span className="text-muted">{fmtTime(e.timestamp)}</span>
                <span className="rounded bg-surface px-1.5 text-xs text-muted">ETH hop {e.hop}</span>
                <Address address={e.from} href={etherscanAddress(e.from)} />
                <span className="text-accent">→</span>
                <Address address={e.to} href={etherscanAddress(e.to)} />
                <span className="font-semibold">
                  {fmt(e.amount)} {e.symbol}
                </span>
                <a href={etherscanTx(e.hash)} target="_blank" rel="noreferrer" className="ml-auto text-xs text-muted hover:text-accent">
                  tx ↗
                </a>
              </li>
            ))}
          </ol>
          <div className="mt-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-background text-left text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">Address</th>
                  <th className="px-3 py-2 font-medium">Hop</th>
                  <th className="px-3 py-2 font-medium">Label</th>
                  <th className="px-3 py-2 font-medium">Received</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {t.endpoints.map((n) => (
                  <tr key={n.address} className="border-t border-border">
                    <td className="px-3 py-2">
                      <Address address={n.address} chars={6} href={etherscanAddress(n.address)} />
                    </td>
                    <td className="px-3 py-2">{n.hop}</td>
                    <td className="px-3 py-2">
                      <EvmLabelText n={n} />
                    </td>
                    <td className="px-3 py-2">{n.hop === 0 ? "" : evmReceived(n, t)}</td>
                    <td className="px-3 py-2 text-muted">{EVM_STOP_TEXT[n.stop!]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {t.stats.truncated && (
        <p className="mt-2 text-xs text-warn">This hit its size or time limit, so some branches weren&apos;t followed.</p>
      )}
      <p className="mt-2 text-xs text-muted">
        History from {t.sources.join(", ") || "public explorers"}; names from Blockscout. Up to {t.config.maxHops} hops on
        Ethereum.
      </p>
    </div>
  );
}

/** Where bridged funds went next on Ethereum. Shown only when a handoff arrived there. */
export function EvmSection({ trace, state }: { trace: TraceResult; state: EvmState }) {
  if (state.status === "idle") return null;
  const bridgeOf = new Map(traceHandoffs(trace).map(({ h }) => [h.srcSignature, BRIDGE_NAME[h.bridge]]));
  return (
    <section>
      <h2 className="text-lg font-semibold">Followed on Ethereum</h2>
      <p className="mt-1 text-sm text-muted">
        Funds a bridge delivered to Ethereum, followed from there in the same token only (look-alike tokens sent by
        scammers are ignored). &quot;Unlabeled&quot; means we can&apos;t identify the address, not that it&apos;s safe.
      </p>
      {state.status === "loading" && <p className="mt-3 animate-pulse text-sm text-muted">Following the funds on Ethereum…</p>}
      {state.status === "error" && (
        <p className="mt-3 text-sm text-warn">Couldn&apos;t follow the funds on Ethereum right now. Reload the page to try again.</p>
      )}
      {state.status === "done" &&
        state.traces.map((t) => <OneTrace key={`${t.sourceSignature}:${t.start}`} t={t} bridge={bridgeOf.get(t.sourceSignature)} />)}
    </section>
  );
}
