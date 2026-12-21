"use client";

import { useEffect, useMemo, useState } from "react";
import { Address } from "@/components/Address";
import { DownloadButtons } from "@/components/DownloadButtons";
import { track } from "@/lib/analytics";
import { SinceControls } from "@/components/SinceControls";
import { addressUrl } from "@/lib/bridges/chains";
import { traceCsv, traceHtml } from "@/lib/export/trace";
import { solscanTx } from "@/lib/solana";
import { formatAmount } from "@/lib/tokens";
import type { TraceNode, TraceResult } from "@/lib/trace/types";
import { EvmSection, useEvmTraces } from "./EvmSection";
import { FlowGraph } from "./FlowGraph";
import { LossSection, TokenChecks, useTokenReport } from "./TokenReport";
import { handoffRoute, handoffStatus, labelText, nodeTone, STOP_TEXT, traceCounts, traceHandoffs } from "./labels";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "done"; trace: TraceResult };

function fmtTime(ts: number) {
  return new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function receivedText(n: TraceNode) {
  return Object.entries(n.received)
    .map(([mint, amt]) => formatAmount(amt, mint))
    .join(", ");
}

export function TraceView({ wallet, since }: { wallet: string; since?: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const ctrl = new AbortController();
    const qs = new URLSearchParams({ wallet });
    if (since) qs.set("since", since);
    const started = Date.now();
    fetch(`/api/trace?${qs}`, { signal: ctrl.signal })
      .then(async (r) => {
        // The platform can answer with a plain-text error page (e.g. a timeout), so don't assume JSON.
        const text = await r.text();
        let body: { error?: string } & Partial<TraceResult>;
        try {
          body = JSON.parse(text);
        } catch {
          const timedOut = r.status === 504 || /timeout/i.test(text);
          track("trace_failed", { reason: timedOut ? "timeout" : "server" });
          throw new Error(
            timedOut
              ? "The trace took too long. Try a later start date, or run it again: finished lookups are cached."
              : "The server hit an error running this trace. Try again in a minute.",
          );
        }
        if (!r.ok) {
          track("trace_failed", { reason: r.status >= 500 ? "server" : "rejected" });
          throw new Error(body.error ?? "Trace failed.");
        }
        const trace = body as TraceResult;
        // Counts and timing only: nothing about which wallets were found.
        track("trace_complete", {
          ...traceCounts(trace),
          bridges: traceHandoffs(trace).length,
          exchanges: trace.endpoints.filter((n) => n.label?.labelType === "exchange").length,
          seconds: Math.round((Date.now() - started) / 1000),
        });
        setState({ status: "done", trace });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState({ status: "error", message: e.message });
      });
    return () => ctrl.abort();
  }, [wallet, since]);

  if (state.status === "loading") {
    return (
      <div className="mt-10 rounded-lg border border-border bg-surface p-8 text-center text-muted">
        <p className="animate-pulse">Following the funds… this can take up to a minute for busy wallets.</p>
      </div>
    );
  }
  if (state.status === "error") {
    return <div className="mt-10 rounded-lg border border-accent/50 bg-surface p-6 text-accent">{state.message}</div>;
  }

  return <TraceBody trace={state.trace} />;
}

/** The finished trace. Graph first; the loss estimate and token checks load in after it. */
function TraceBody({ trace }: { trace: TraceResult }) {
  const tokenState = useTokenReport(trace);
  const evmState = useEvmTraces(trace);
  const evm = useMemo(() => (evmState.status === "done" ? evmState.traces : []), [evmState]);
  const exchanges = trace.endpoints.filter((n) => n.label?.labelType === "exchange");
  const deposits = trace.nodes.filter((n) => n.hints?.some((h) => h.category === "exchange_deposit"));
  const handoffs = traceHandoffs(trace);
  // Counts include bridge exits and Ethereum hops, and update when the Ethereum follow-up arrives.
  const counts = traceCounts(trace, evm);
  /** Transfers and bridge exits, in time order. */
  const timeline: ({ t: number; e: TraceResult["edges"][number] } | { t: number; bridge: (typeof handoffs)[number] })[] = [
    ...trace.edges.map((e) => ({ t: e.timestamp, e })),
    ...handoffs.map((b) => ({ t: b.h.timestamp, bridge: b })),
  ].sort((a, b) => a.t - b.t);
  const report = tokenState.status === "done" ? tokenState.report : null;
  const download = (
    <DownloadButtons
      report="trace"
      filename={`raventracer-trace-${trace.victim.slice(0, 6)}-${new Date(trace.since * 1000).toISOString().slice(0, 10)}`}
      csv={() => traceCsv(trace, report, evm)}
      html={() => traceHtml(trace, report, window.location.href, evm)}
      note={
        tokenState.status === "loading"
          ? "Dollar values are still loading; wait for them to include them."
          : evmState.status === "loading"
            ? "Still following funds on Ethereum; wait to include them."
            : undefined
      }
    />
  );

  if (!trace.edges.length && !handoffs.length) {
    return (
      <>
      <div className="mt-8">{download}</div>
      <div className="mt-4 rounded-lg border border-border bg-surface p-6">
        <p className="font-semibold">No outgoing transfers found since {fmtTime(trace.since)}.</p>
        <p className="mt-1 text-sm text-muted">
          If the drain happened before that, search further back. Transfers below the dust threshold and swaps inside
          the wallet are not counted.
        </p>
        <SinceControls wallet={trace.victim} />
      </div>
      <MarketplaceSection trace={trace} />
      </>
    );
  }

  return (
    <div className="mt-8 space-y-10">
      <div className="mb-4">{download}</div>
      <section>
        <h2 className="text-lg font-semibold">Flow graph</h2>
        <p className="mb-3 text-sm text-muted">Columns are hops from the starting wallet. Click any wallet to highlight how the money reached it.</p>
        <FlowGraph trace={trace} evm={evm} />
      </section>

      <section className="grid gap-3 text-sm sm:grid-cols-4">
        {[
          ["Transfers traced", counts.transfers],
          ["Wallets reached", counts.wallets],
          ["Endpoints", counts.endpoints],
          ["Since", fmtTime(trace.since)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-border bg-surface p-3">
            <p className="text-muted">{k}</p>
            <p className="mt-1 font-semibold">{v}</p>
          </div>
        ))}
      </section>
      <details className="text-sm text-muted">
        <summary className="cursor-pointer hover:text-foreground">Change start date</summary>
        <SinceControls wallet={trace.victim} />
      </details>
      {trace.stats.truncated && (
        <p className="text-sm text-warn">
          This trace hit its size or time limit ({trace.config.maxWallets} wallets), so some branches were not followed.
        </p>
      )}

      {trace.stats.fetchFailed > 0 && (
        <p className="text-sm text-warn">
          {trace.stats.fetchFailed} wallet{trace.stats.fetchFailed > 1 ? "s" : ""} couldn&apos;t be fetched (API rate limit). Rerun in a minute; finished
          lookups are cached, so the rerun is faster.
        </p>
      )}

      {exchanges.length > 0 && (
        <section className="rounded-lg border border-ok/40 bg-ok/5 p-5">
          <h2 className="font-semibold text-ok">Next steps: funds reached an exchange</h2>
          <p className="mt-1 text-sm text-muted">
            Report each deposit address below to that exchange&apos;s support or security team, with this trace link and
            the transaction signatures. Exchanges can freeze deposits, but only if they hear about it quickly.
          </p>
          {deposits.length > 0 && (
            <ul className="mt-3 space-y-2 text-sm">
              {deposits.map((n) => {
                const hint = n.hints!.find((h) => h.category === "exchange_deposit")!;
                return (
                  <li key={n.address}>
                    <Address address={n.address} chars={6} /> received {receivedText(n)}.{" "}
                    <span className="text-muted">
                      Raven Tracer pattern: {hint.text} This is a guess from the transfers, not a confirmed label.{" "}
                      {hint.evidence.slice(0, 3).map((sig, i) => (
                        <a key={sig} href={solscanTx(sig)} target="_blank" rel="noreferrer" className="hover:text-accent">
                          tx {i + 1} ↗{" "}
                        </a>
                      ))}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <ul className="mt-3 space-y-1 text-sm">
            {exchanges.map((n) => (
              <li key={n.address}>
                <span className="font-semibold">{n.label!.name}</span>: <Address address={n.address} chars={6} /> received{" "}
                {receivedText(n)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <LossSection state={tokenState} />

      <section>
        <h2 className="text-lg font-semibold">Where the funds ended up</h2>
        <p className="mt-1 text-sm text-muted">
          &quot;Unlabeled&quot; means we can&apos;t identify the wallet, not that it&apos;s safe. It may be an exchange deposit
          address we don&apos;t know about yet: open it in a block explorer to check before ruling it out.
        </p>
        {handoffs.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            Some funds left Solana through a bridge. The rows with a chain name show where the bridge says they went,
            looked up from the bridge&apos;s own records. Funds that arrived on Ethereum are followed further below;
            for other chains, open the address in that chain&apos;s explorer to see what happened next.
          </p>
        )}
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Wallet</th>
                <th className="px-3 py-2 font-medium">Hop</th>
                <th className="px-3 py-2 font-medium">Label</th>
                <th className="px-3 py-2 font-medium">Received</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {trace.endpoints.map((n) => {
                const tone = nodeTone(n);
                return (
                  <tr key={n.address} className="border-t border-border">
                    <td className="px-3 py-2"><Address address={n.address} /></td>
                    <td className="px-3 py-2">{n.hop}</td>
                    <td className="px-3 py-2">
                      {n.label ? (
                        <span style={{ color: tone.border }}>
                          {labelText(n)}{" "}
                          {n.label.reasonCodes.length > 0 && (
                            <span className="text-muted">({n.label.reasonCodes.join(", ")})</span>
                          )}
                        </span>
                      ) : (
                        <span className="text-muted">Unlabeled</span>
                      )}
                    </td>
                    <td className="px-3 py-2">{receivedText(n)}</td>
                    <td className="px-3 py-2 text-muted">{STOP_TEXT[n.stop!]}</td>
                  </tr>
                );
              })}
              {handoffs.map(({ from, h }) => (
                <tr key={`${h.srcSignature}:${from.address}`} className="border-t border-border">
                  <td className="px-3 py-2">
                    {h.dest ? (
                      <Address address={h.dest.address} chars={6} href={addressUrl(h.dest.chain, h.dest.address) ?? null} />
                    ) : (
                      <span className="text-muted">Not known yet</span>
                    )}
                  </td>
                  <td className="px-3 py-2">{from.hop + 1}</td>
                  <td className="px-3 py-2" style={{ color: "var(--tone-bridge)" }}>
                    {handoffRoute(h)}
                  </td>
                  <td className="px-3 py-2">{formatAmount(h.amount, h.mint)} sent</td>
                  <td className="px-3 py-2 text-muted">
                    {handoffStatus(h)}
                    {h.resolvedBy && <> · via {h.resolvedBy}</>}
                    <span className="ml-1 whitespace-nowrap">
                      <a href={solscanTx(h.srcSignature)} target="_blank" rel="noreferrer" className="hover:text-accent">
                        Solana tx ↗
                      </a>
                      {h.explorerUrl && (
                        <a href={h.explorerUrl} target="_blank" rel="noreferrer" className="ml-2 hover:text-accent">
                          {h.dest?.chain ?? "Destination"} tx ↗
                        </a>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <EvmSection trace={trace} state={evmState} />

      <section>
        <h2 className="text-lg font-semibold">Timeline</h2>
        <ol className="mt-3 space-y-2">
          {timeline.map((item) =>
            "bridge" in item ? (
              <li
                key={`bridge:${item.bridge.h.srcSignature}:${item.bridge.from.address}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed px-3 py-2 text-sm"
                style={{ borderColor: "var(--tone-bridge)" }}
              >
                <span className="text-muted">{fmtTime(item.t)}</span>
                <span className="rounded bg-background px-1.5 text-xs text-muted">hop {item.bridge.from.hop + 1}</span>
                <Address address={item.bridge.from.address} />
                <span style={{ color: "var(--tone-bridge)" }}>→ {handoffRoute(item.bridge.h)}</span>
                <span className="font-semibold">{formatAmount(item.bridge.h.amount, item.bridge.h.mint)}</span>
                <a
                  href={solscanTx(item.bridge.h.srcSignature)}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto text-xs text-muted hover:text-accent"
                >
                  tx ↗
                </a>
              </li>
            ) : (
            <li key={item.e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
              <span className="text-muted">{fmtTime(item.e.timestamp)}</span>
              <span className="rounded bg-background px-1.5 text-xs text-muted">hop {item.e.hop}</span>
              <Address address={item.e.from} />
              <span className="text-accent">→</span>
              <Address address={item.e.to} />
              <span className="font-semibold">{item.e.kind === "NFT" ? "NFT" : formatAmount(item.e.amount, item.e.mint)}</span>
              <a href={solscanTx(item.e.signature)} target="_blank" rel="noreferrer" className="ml-auto text-xs text-muted hover:text-accent">
                tx ↗
              </a>
            </li>
            ),
          )}
        </ol>
      </section>

      <TokenChecks state={tokenState} />

      <MarketplaceSection trace={trace} />

      <p className="text-xs text-muted">
        Onchain analysis, not legal proof. Wallets are &quot;linked to&quot; the flow by transfers only. Swaps inside a wallet
        ({trace.stats.swapsSeen}), marketplace activity ({trace.stats.marketplaceSeen}) and {trace.stats.dustSkipped} dust
        transfers were not followed.
      </p>
    </div>
  );
}

/** Victim's NFT marketplace activity. Listed for context (a drain can be a lowball sale), never traced. */
function MarketplaceSection({ trace }: { trace: TraceResult }) {
  if (!trace.marketplace?.length) return null;
  const sales = trace.marketplace.filter((m) => m.type === "NFT_SALE");
  return (
    <details className="mt-6 rounded-lg border border-border bg-surface p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        Marketplace activity, not traced ({sales.length} sale{sales.length === 1 ? "" : "s"}, {trace.marketplace.length} total)
      </summary>
      <p className="mt-2 text-muted">
        NFT sales, listings and bids go through a marketplace, so the buyer isn&apos;t treated as a destination for stolen
        funds. If the wallet&apos;s owner didn&apos;t make these, look for a burst of sales far below floor price.
      </p>
      <ol className="mt-3 space-y-1.5">
        {trace.marketplace.map((m) => (
          <li key={m.signature} className="flex flex-wrap gap-x-3">
            <span className="text-muted">{fmtTime(m.timestamp)}</span>
            <span className="rounded bg-background px-1.5 text-xs text-muted">{m.type.replace("NFT_", "").replaceAll("_", " ").toLowerCase()}</span>
            <span className="min-w-0 flex-1 break-words">{m.description || `${m.source} ${m.type}`}</span>
            <a href={solscanTx(m.signature)} target="_blank" rel="noreferrer" className="text-xs text-muted hover:text-accent">tx ↗</a>
          </li>
        ))}
      </ol>
    </details>
  );
}
