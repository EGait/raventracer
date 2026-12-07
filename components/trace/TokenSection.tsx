"use client";

import { useEffect, useMemo, useState } from "react";
import { Address } from "@/components/Address";
import { solscanTx } from "@/lib/solana";
import { formatAmount, tokenSymbol } from "@/lib/tokens";
import type { PriceSourceName, TokenReport, TraceResult } from "@/lib/trace/types";

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 100 ? 2 : 0 });

const SOURCE_NAME: Record<PriceSourceName, string> = {
  jupiter: "Jupiter",
  coingecko: "CoinGecko",
  geckoterminal: "GeckoTerminal pool price",
  pegged: "stablecoins at $1",
};

type State = { status: "loading" } | { status: "error" } | { status: "done"; report: TokenReport };

/** Loss estimate and token checks. Loaded after the trace, so a slow price source never holds up the graph. */
export function TokenSection({ trace }: { trace: TraceResult }) {
  const [state, setState] = useState<State>({ status: "loading" });

  const request = useMemo(() => {
    const outflows = trace.edges
      .filter((e) => e.from === trace.victim && e.kind !== "NFT")
      .map((e) => ({ signature: e.signature, to: e.to, mint: e.mint, amount: e.amount, timestamp: e.timestamp }));
    const mints = [...new Set(trace.edges.filter((e) => e.kind === "SPL").map((e) => e.mint))];
    return { outflows, mints };
  }, [trace]);

  useEffect(() => {
    if (!request.outflows.length && !request.mints.length) return;
    const ctrl = new AbortController();
    fetch("/api/trace/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: ctrl.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        setState({ status: "done", report: (await r.json()) as TokenReport });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState({ status: "error" });
      });
    return () => ctrl.abort();
  }, [request]);

  if (!request.outflows.length && !request.mints.length) return null;
  if (state.status === "loading") {
    return <p className="animate-pulse text-sm text-muted">Pricing the transfers and checking tokens…</p>;
  }
  if (state.status === "error") {
    return <p className="text-sm text-muted">Couldn&apos;t load prices and token checks this time. Reload to try again.</p>;
  }

  const { loss, tokens } = state.report;
  const sources = new Set(loss.items.flatMap((x) => [x.atSource, x.nowSource]).filter(Boolean) as PriceSourceName[]);
  const flagged = Object.values(tokens).filter((t) => t.flags.length);
  const checked = Object.values(tokens).filter((t) => t.checked).length;
  const noHistory = loss.items.length > 0 && loss.unpricedAtTheft === loss.items.length;

  return (
    <div className="space-y-10">
      {loss.items.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Estimated value sent out</h2>
          <p className="mt-1 text-sm text-muted">
            Every traced transfer out of this wallet in the window, priced at the hour it happened. Not every transfer
            is necessarily theft: remove any you made yourself.
          </p>
          <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-muted">At the time of the transfers</p>
              <p className="mt-1 text-xl font-semibold">{noHistory ? "Not available" : usd(loss.totalAtTheft)}</p>
              {loss.unpricedAtTheft > 0 && !noHistory && (
                <p className="mt-1 text-xs text-muted">
                  {loss.unpricedAtTheft} transfer{loss.unpricedAtTheft === 1 ? "" : "s"} had no price for that hour and
                  {loss.unpricedAtTheft === 1 ? " isn't" : " aren't"} counted.
                </p>
              )}
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <p className="text-muted">Same tokens at today&apos;s prices</p>
              <p className="mt-1 text-xl font-semibold">{usd(loss.totalNow)}</p>
              {loss.unpricedNow > 0 && (
                <p className="mt-1 text-xs text-muted">
                  {loss.unpricedNow} transfer{loss.unpricedNow === 1 ? "" : "s"} of tokens with no reliable price today
                  {loss.unpricedNow === 1 ? " isn't" : " aren't"} counted.
                </p>
              )}
            </div>
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-muted hover:text-foreground">Each transfer</summary>
            <ol className="mt-2 space-y-1.5">
              {loss.items.map((x) => (
                <li key={`${x.signature}:${x.to}:${x.mint}:${x.amount}`} className="flex flex-wrap items-center gap-x-3">
                  <span className="font-semibold">{formatAmount(x.amount, x.mint)}</span>
                  <span className="text-muted">to</span>
                  <Address address={x.to} />
                  <span>
                    {x.usdAtTheft != null ? usd(x.usdAtTheft) : "no price then"}
                    {x.atSource && <span className="text-muted"> ({SOURCE_NAME[x.atSource]})</span>}
                  </span>
                  <a href={solscanTx(x.signature)} target="_blank" rel="noreferrer" className="ml-auto text-xs text-muted hover:text-accent">
                    tx ↗
                  </a>
                </li>
              ))}
            </ol>
          </details>
          <p className="mt-2 text-xs text-muted">
            Prices: {[...sources].map((s) => SOURCE_NAME[s]).join(", ") || "none found"}.
            {(sources.has("coingecko") || sources.has("geckoterminal")) && (
              <>
                {" "}
                Data provided by{" "}
                <a href="https://www.coingecko.com" target="_blank" rel="noreferrer" className="underline hover:text-accent">
                  CoinGecko
                </a>
                .
              </>
            )}
          </p>
        </section>
      )}

      {Object.keys(tokens).length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Token checks</h2>
          <p className="mt-1 text-sm text-muted">
            What each token&apos;s issuer can still do, read from the chain, plus RugCheck&apos;s danger-level warnings.
            These are warning signs, not proof of a scam: big legitimate tokens keep some of these powers too.
          </p>
          {flagged.length === 0 ? (
            <p className="mt-3 text-sm">
              Nothing flagged across {checked} token{checked === 1 ? "" : "s"} checked.
            </p>
          ) : (
            <ul className="mt-3 space-y-3 text-sm">
              {flagged.map((t) => (
                <li key={t.mint} className="rounded-lg border border-warn/40 bg-surface p-3">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{t.symbol ?? tokenSymbol(t.mint)}</span>
                    {t.name && <span className="text-muted">{t.name}</span>}
                    <Address address={t.mint} />
                    {t.rugcheck && (
                      <a
                        href={`https://rugcheck.xyz/tokens/${t.mint}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-muted hover:text-accent"
                      >
                        RugCheck report (outside site) ↗
                      </a>
                    )}
                  </p>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-muted">
                    {t.flags.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
