"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Address } from "@/components/Address";
import { DownloadButtons } from "@/components/DownloadButtons";
import { track } from "@/lib/analytics";
import { moneyCsv, moneyHtml } from "@/lib/export/money";
import { solscanTx } from "@/lib/solana";
import type { CategoryId, Holding, MoneyResult } from "@/lib/money/types";
import { DailyChart } from "./DailyChart";
import { amount, catColor, catHint, catLabel, pct, usd } from "./format";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "done"; data: MoneyResult };

const PERIODS = [7, 30, 90];

export function MoneyView({ wallet, days }: { wallet: string; days: number }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`/api/money?wallet=${wallet}&days=${days}`, { signal: ctrl.signal })
      .then(async (r) => {
        const text = await r.text();
        let body: { error?: string } & Partial<MoneyResult>;
        try {
          body = JSON.parse(text);
        } catch {
          throw new Error("The server took too long. Try again: finished lookups are cached.");
        }
        if (!r.ok) throw new Error(body.error ?? "Couldn't load this wallet.");
        setState({ status: "done", data: body as MoneyResult });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState({ status: "error", message: e.message });
      });
    return () => ctrl.abort();
  }, [wallet, days]);

  return (
    <>
      <nav className="mt-4 flex gap-2 text-sm" aria-label="Time period">
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/money/${wallet}?days=${p}`}
            onClick={() => p !== days && track("spending_period", { days: p })}
            className={`rounded-md border px-3 py-1.5 ${p === days ? "border-accent text-foreground" : "border-border text-muted hover:text-foreground"}`}
          >
            Last {p} days
          </Link>
        ))}
      </nav>
      {state.status === "loading" && (
        <div className="mt-8 rounded-lg border border-border bg-surface p-8 text-center text-muted">
          <p className="animate-pulse">Reading your wallet and pricing every token…</p>
        </div>
      )}
      {state.status === "error" && (
        <div className="mt-8 rounded-lg border border-accent/50 bg-surface p-6 text-accent">{state.message}</div>
      )}
      {state.status === "done" && <Report data={state.data} />}
    </>
  );
}

function Report({ data }: { data: MoneyResult }) {
  const { holdings, spending } = data;
  const top = [...spending.byCategory].sort((a, b) => b.usd - a.usd)[0];
  const topToken = spending.tokens[0];
  // Sale proceeds from tokens bought in this period, so a trader's round trips don't read as pure spending.
  const soldBack = spending.tokens.reduce((s, t) => s + t.soldUsd, 0);
  const otherIn = Math.max(0, spending.inUsd - soldBack);
  const realAssets = holdings.tokens.filter((t) => t.status === "ok").length + 1; // + SOL

  return (
    <div className="mt-8 space-y-10">
      <div className="mb-4 flex justify-end">
        <DownloadButtons
          report="spending"
          filename={`raventracer-spending-${data.wallet.slice(0, 6)}-${data.days}d`}
          csv={() => moneyCsv(data)}
          html={() => moneyHtml(data, window.location.href)}
        />
      </div>
      {/* Headline in plain English */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-6">
          <p className="text-sm text-muted">Your wallet is worth</p>
          <p className="mt-1 text-5xl font-bold tracking-tight">{usd(holdings.totalUsd, { compact: true })}</p>
          <p className="mt-2 text-sm text-muted">
            {realAssets} {realAssets === 1 ? "asset" : "assets"} with a real market
            {holdings.nftCount ? `, plus ${holdings.nftCount} ${holdings.nftCount === 1 ? "NFT" : "NFTs"}` : ""}.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-6">
          <p className="text-sm text-muted">You spent in the last {data.days} days</p>
          <p className="mt-1 text-5xl font-bold tracking-tight">{usd(spending.totalUsd, { compact: true })}</p>
          <p className="mt-2 text-sm text-muted">
            {top && spending.totalUsd > 0 && (
              <>
                Most of it went to <strong className="text-foreground">{catLabel(top.id).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}</strong> (
                {Math.round((top.usd / spending.totalUsd) * 100)}%)
                {top.id === "tokens" && topToken ? (
                  <>
                    , mostly <strong className="text-foreground">{topToken.symbol}</strong>.
                  </>
                ) : (
                  "."
                )}
              </>
            )}
            {soldBack >= 1 && (
              <>
                {" "}
                <strong className="text-foreground">{usd(soldBack, { compact: true })}</strong> of it came back when you
                sold those tokens.
              </>
            )}
            {otherIn >= 1 && <> {usd(otherIn, { compact: true })} {soldBack >= 1 ? "more " : ""}came in.</>}
          </p>
        </div>
      </section>

      <WhereItWent data={data} />
      <TokensBought data={data} />
      <WhereItIs data={data} />
      <Recipients data={data} />
      <Biggest data={data} />

      <p className="border-t border-border pt-4 text-xs text-muted">
        Prices, token names, logos and liquidity:{" "}
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer" className="underline hover:text-foreground">
          Data provided by CoinGecko
        </a>
        . SOL is valued at the hourly price when each payment happened; other tokens at today&apos;s price
        {spending.estimatedCount ? ` (${spending.estimatedCount} payments)` : ""}. Read {spending.txCount} transactions
        {spending.truncated ? ", the most we read at once, so older activity in this period isn't counted" : ""}.
        {spending.unpricedCount ? ` ${spending.unpricedCount} payments in tokens with no price aren't counted.` : ""}
      </p>
    </div>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold">{title}</h2>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function WhereItWent({ data }: { data: MoneyResult }) {
  const { spending } = data;
  if (spending.totalUsd <= 0) {
    return (
      <Section title="Where your money went">
        <p className="rounded-lg border border-border bg-surface p-6 text-muted">
          No spending found in the last {data.days} days.
        </p>
      </Section>
    );
  }
  const cats = spending.byCategory;
  const max = Math.max(...cats.map((c) => c.usd));
  return (
    <Section title="Where your money went" sub="Every payment out of this wallet, grouped by what it was for.">
      <div className="rounded-lg border border-border bg-surface p-5">
        {/* One whole split into parts: a segmented bar, 2px surface gaps between segments. */}
        <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded" role="img" aria-label="Share of spending by category">
          {cats.map((c) => (
            <div
              key={c.id}
              title={`${catLabel(c.id)}: ${usd(c.usd)}`}
              style={{ width: `${(c.usd / spending.totalUsd) * 100}%`, background: catColor(c.id) }}
            />
          ))}
        </div>
        {/* Meter list doubles as the legend: color swatch + name + figure on every row. */}
        <ul className="mt-5 space-y-3">
          {[...cats].sort((a, b) => b.usd - a.usd).map((c) => (
            <CategoryRow key={c.id} id={c.id} usd={c.usd} count={c.count} share={c.usd / spending.totalUsd} width={c.usd / max} />
          ))}
        </ul>
        <div className="mt-6 border-t border-border pt-4">
          <p className="mb-2 text-sm font-medium">Day by day</p>
          <DailyChart daily={spending.daily} />
        </div>
      </div>
    </Section>
  );
}

function CategoryRow({ id, usd: v, count, share, width }: { id: CategoryId; usd: number; count: number; share: number; width: number }) {
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[12rem_1fr_7rem]">
      <span className="flex items-center gap-2 text-sm" title={catHint(id)}>
        <span className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: catColor(id) }} />
        {catLabel(id)}
      </span>
      <span className="order-3 col-span-2 h-2 rounded-full bg-border/60 sm:order-none sm:col-span-1">
        <span className="block h-2 rounded-full" style={{ width: `${Math.max(width * 100, 1)}%`, background: catColor(id) }} />
      </span>
      <span className="text-right text-sm tabular-nums">
        <strong>{usd(v)}</strong> <span className="text-muted">{Math.round(share * 100)}%</span>
        <span className="block text-xs text-muted">{count} {count === 1 ? "payment" : "payments"}</span>
      </span>
    </li>
  );
}

function TokenLogo({ src, symbol }: { src: string | null; symbol: string }) {
  if (!src) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-border text-xs font-semibold">
        {symbol.slice(0, 3)}
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- remote token logos from CoinGecko
  return <img src={src} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full bg-border" loading="lazy" />;
}

function TokensBought({ data }: { data: MoneyResult }) {
  const tokens = data.spending.tokens.slice(0, 10);
  if (!tokens.length) return null;
  const max = tokens[0].spentUsd;
  return (
    <Section
      title="What you spent the most on"
      sub="Tokens you bought, what you got back selling them, and what's left at today's CoinGecko price."
    >
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {tokens.map((t) => {
          const result = t.heldUsd == null ? null : t.soldUsd + t.heldUsd - t.spentUsd;
          return (
            <li key={t.mint} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 p-4">
              <TokenLogo src={t.image} symbol={t.symbol} />
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {t.symbol} <span className="text-sm font-normal text-muted">{t.name !== t.symbol ? t.name : ""}</span>
                </p>
                <span className="mt-1 block h-1.5 rounded-full bg-border/60">
                  <span className="block h-1.5 rounded-full" style={{ width: `${(t.spentUsd / max) * 100}%`, background: catColor("tokens") }} />
                </span>
                <p className="mt-1 text-xs text-muted">
                  {t.buys} {t.buys === 1 ? "buy" : "buys"}
                  {t.soldUsd > 0 && <> · sold for {usd(t.soldUsd)}</>}
                  {t.heldUsd != null && <> · still hold {usd(t.heldUsd)}</>}
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-semibold">{usd(t.spentUsd)}</p>
                {result != null && (
                  <p className={`text-xs ${result >= 0 ? "text-ok" : "text-accent"}`}>
                    {result >= 0 ? "▲ up " : "▼ down "}
                    {usd(Math.abs(result))}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function HoldingRow({ h, total }: { h: Holding; total: number }) {
  return (
    <li className="grid grid-cols-[auto_1fr_auto] items-center gap-3 p-4">
      <TokenLogo src={h.image} symbol={h.symbol} />
      <div className="min-w-0">
        <p className="truncate font-medium">
          {h.symbol} <span className="text-sm font-normal text-muted">{amount(h.amount)}</span>
        </p>
        {h.status === "ok" && h.valueUsd != null && total > 0 && (
          <span className="mt-1 block h-1.5 rounded-full bg-border/60">
            <span className="block h-1.5 rounded-full bg-foreground/60" style={{ width: `${Math.max((h.valueUsd / total) * 100, 0.5)}%` }} />
          </span>
        )}
      </div>
      <div className="text-right tabular-nums">
        <p className="font-semibold">{h.valueUsd != null ? usd(h.valueUsd) : "—"}</p>
        {h.change24h != null && h.change24h !== 0 && (
          <p className={`text-xs ${h.change24h >= 0 ? "text-ok" : "text-accent"}`}>
            {h.change24h >= 0 ? "▲" : "▼"} {pct(h.change24h)} today
          </p>
        )}
      </div>
    </li>
  );
}

function WhereItIs({ data }: { data: MoneyResult }) {
  const { holdings } = data;
  const ok = holdings.tokens.filter((t) => t.status === "ok");
  const junk = holdings.tokens.filter((t) => t.status !== "ok");
  const sol: Holding = {
    mint: "SOL",
    symbol: "SOL",
    name: "Solana",
    image: "https://assets.coingecko.com/coins/images/4128/small/solana.png",
    amount: holdings.sol.amount,
    priceUsd: holdings.sol.priceUsd,
    valueUsd: holdings.sol.valueUsd,
    change24h: holdings.sol.change24h,
    liquidityUsd: null,
    status: "ok",
  };
  const rows = [sol, ...ok].sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  return (
    <Section title="Where your money is now" sub="What this wallet holds today, priced by CoinGecko.">
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {rows.slice(0, 15).map((h) => (
          <HoldingRow key={h.mint} h={h} total={holdings.totalUsd} />
        ))}
      </ul>
      {rows.length > 15 && <p className="mt-2 text-sm text-muted">+ {rows.length - 15} smaller holdings.</p>}
      {junk.length > 0 && (
        <details className="mt-4 rounded-lg border border-warn/50 bg-surface p-4">
          <summary className="cursor-pointer text-sm">
            <span className="font-semibold text-warn">⚠ {junk.length} tokens you probably can&apos;t sell</span>
            <span className="text-muted"> — not counted in your total</span>
          </summary>
          <p className="mt-3 text-sm text-muted">
            These have little or no trading market on CoinGecko. Most are spam airdrops. Don&apos;t try to sell them
            through a link, website or &ldquo;claim&rdquo; page in their name: that&apos;s how wallets get drained.
          </p>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {junk.slice(0, 30).map((h) => (
              <li key={h.mint} className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2">
                <span className="truncate">{h.symbol}</span>
                <span className="shrink-0 text-xs text-muted">
                  {h.status === "illiquid" ? `only ${usd(h.liquidityUsd ?? 0)} liquidity` : "no market found"}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {holdings.uncheckedTokens > 0 && (
        <p className="mt-2 text-xs text-muted">
          {holdings.uncheckedTokens} more tokens weren&apos;t checked (this wallet holds a lot of them) and aren&apos;t counted.
        </p>
      )}
    </Section>
  );
}

function Recipients({ data }: { data: MoneyResult }) {
  const r = data.spending.recipients;
  if (!r.length) return null;
  return (
    <Section title="Who you sent the most to" sub="Wallets that received transfers from you. A wallet with no name tag is one we can't identify, which includes most exchange deposit addresses.">
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {r.map((x) => (
          <li key={x.address} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <span className="flex items-center gap-2">
              <Address address={x.address} />
              {x.name && <span className="rounded bg-border px-2 py-0.5 text-xs">{x.name}</span>}
            </span>
            <span className="text-sm tabular-nums">
              <strong>{usd(x.usd)}</strong>{" "}
              <span className="text-muted">
                in {x.count} {x.count === 1 ? "transfer" : "transfers"}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted">
        Money left that you didn&apos;t send?{" "}
        <Link href={`/trace/${data.wallet}`} className="text-accent underline">
          Trace where it went
        </Link>
        .
      </p>
    </Section>
  );
}

function Biggest({ data }: { data: MoneyResult }) {
  const b = data.spending.biggest;
  if (!b.length) return null;
  return (
    <Section title="Your biggest payments">
      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
        {b.map((it) => (
          <li key={it.signature} className="flex items-center justify-between gap-3 p-4 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: catColor(it.category) }} />
              <a href={solscanTx(it.signature)} target="_blank" rel="noreferrer" className="truncate hover:text-accent">
                {it.what}
              </a>
              <span className="shrink-0 text-xs text-muted">
                {new Date(it.timestamp * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">
              {usd(it.usd)}
              {it.estimated && <span className="text-xs font-normal text-muted" title="Valued at today's price"> *</span>}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}
