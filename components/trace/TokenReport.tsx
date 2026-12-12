"use client";

import { useEffect, useMemo, useState } from "react";
import { Address } from "@/components/Address";
import { solscanTx } from "@/lib/solana";
import { formatAmount, tokenSymbol } from "@/lib/tokens";
import type { BridgeName, PriceSourceName, TokenReport, TraceResult } from "@/lib/trace/types";
import { BRIDGE_NAME, bridgeLossTo } from "./labels";

const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 100 ? 2 : 0 });

const SOURCE_NAME: Record<PriceSourceName, string> = {
  jupiter: "Jupiter",
  coingecko: "CoinGecko",
  geckoterminal: "GeckoTerminal pool price",
  pegged: "stablecoins at $1",
};

/** CoinGecko's view of a token in one plain line, e.g. "CoinGecko: verified · Tokenized Stocks · trust score 68/100". */
function cgSummary(c: NonNullable<TokenReport["tokens"][string]["coingecko"]>): string {
  const parts = [c.verified ? "verified" : "not verified"];
  if (c.categories.length) parts.push(c.categories.slice(0, 2).join(", "));
  if (c.gtScore != null) parts.push(`trust score ${Math.round(c.gtScore)}/100`);
  if (c.holders != null) parts.push(`${c.holders.toLocaleString("en-US")} holders`);
  if (c.top10Pct != null) parts.push(`top 10 hold ${Math.round(c.top10Pct)}%`);
  return `CoinGecko: ${parts.join(" · ")}`;
}

export type TokenReportState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "done"; report: TokenReport };

/**
 * Loads the loss estimate and token checks once per trace. It runs after the trace, so a slow price source never
 * holds up the graph; the page shows the two halves in different places.
 */
export function useTokenReport(trace: TraceResult): TokenReportState {
  const [state, setState] = useState<TokenReportState>({ status: "loading" });

  const request = useMemo(() => {
    const outflows = trace.edges
      .filter((e) => e.from === trace.victim && e.kind !== "NFT")
      .map((e) => ({ signature: e.signature, to: e.to, mint: e.mint, amount: e.amount, timestamp: e.timestamp }));
    // Funds the starting wallet sent straight into a bridge were taken too.
    for (const h of trace.nodes.find((n) => n.isVictim)?.bridgeOut ?? []) {
      outflows.push({ signature: h.srcSignature, to: bridgeLossTo(h), mint: h.mint, amount: h.amount, timestamp: h.timestamp });
    }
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

  if (!request.outflows.length && !request.mints.length) return { status: "none" };
  return state;
}

function Status({ state, what }: { state: TokenReportState; what: string }) {
  if (state.status === "loading") return <p className="animate-pulse text-sm text-muted">{what}…</p>;
  if (state.status === "error") {
    return <p className="text-sm text-muted">Couldn&apos;t load this part this time. Reload to try again.</p>;
  }
  return null;
}

/** "Estimated value sent out": what left the wallet, priced then and now. */
export function LossSection({ state }: { state: TokenReportState }) {
  if (state.status !== "done") return <Status state={state} what="Pricing the transfers" />;
  const { loss } = state.report;
  if (!loss.items.length) return null;
  const sources = new Set(loss.items.flatMap((x) => [x.atSource, x.nowSource]).filter(Boolean) as PriceSourceName[]);
  const noHistory = loss.items.length > 0 && loss.unpricedAtTheft === loss.items.length;

  return (
    <>
      {(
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
                  {x.to.startsWith("bridge:") ? (
                    <span className="text-muted">into {BRIDGE_NAME[x.to.slice(7) as BridgeName] ?? "a bridge"}</span>
                  ) : (
                    <>
                      <span className="text-muted">to</span>
                      <Address address={x.to} />
                    </>
                  )}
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

    </>
  );
}

/** "Token checks": CoinGecko trust data, issuer powers and RugCheck warnings for every token that moved. */
export function TokenChecks({ state }: { state: TokenReportState }) {
  if (state.status !== "done") return <Status state={state} what="Checking the tokens" />;
  const { tokens } = state.report;
  // Flagged tokens first, then tokens CoinGecko knows about, so the useful context is always visible.
  const shown = Object.values(tokens)
    .filter((t) => t.flags.length || t.coingecko)
    .sort((a, b) => b.flags.length - a.flags.length);
  const checked = Object.values(tokens).filter((t) => t.checked).length;

  return (
    <>
      {Object.keys(tokens).length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Token checks</h2>
          <p className="mt-1 text-sm text-muted">
            For each token that moved: CoinGecko&apos;s trust data, what the issuer can still do (read from the chain),
            and RugCheck&apos;s most serious warnings. These are warning signs, not proof of a scam: big legitimate
            tokens keep some of these powers too.
          </p>
          {shown.length === 0 ? (
            <p className="mt-3 text-sm">
              Nothing flagged across {checked} token{checked === 1 ? "" : "s"} checked.
            </p>
          ) : (
            <ul className="mt-3 space-y-3 text-sm">
              {shown.map((t) => (
                <li
                  key={t.mint}
                  className={`rounded-lg border bg-surface p-3 ${t.flags.length ? "border-warn/40" : "border-border"}`}
                >
                  <p className="flex flex-wrap items-center gap-2">
                    {t.coingecko?.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.coingecko.imageUrl} alt="" width={20} height={20} className="rounded-full" />
                    )}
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
                  {t.coingecko && <p className="mt-1.5 text-xs">{cgSummary(t.coingecko)}</p>}
                  {t.flags.length > 0 ? (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-muted">
                      {t.flags.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-muted">Nothing flagged.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {shown.some((t) => t.coingecko) && (
            <p className="mt-2 text-xs text-muted">
              Token trust data provided by{" "}
              <a href="https://www.coingecko.com" target="_blank" rel="noreferrer" className="underline hover:text-accent">
                CoinGecko
              </a>
              .
            </p>
          )}
        </section>
      )}
    </>
  );
}
