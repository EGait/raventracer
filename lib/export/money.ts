import { amount, catLabel, usd } from "@/components/money/format";
import { csvRows, esc, reportDocument, table, utc } from "@/lib/export/download";
import type { MoneyResult } from "@/lib/money/types";

const r2 = (n: number | null | undefined) => (n == null ? "" : Math.round(n * 100) / 100);
const share = (part: number, total: number) => {
  const p = (part / (total || 1)) * 100;
  return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`;
};

/** Spending page as CSV: one block per section, separated by a blank line, so it opens cleanly in a spreadsheet. */
export function moneyCsv(d: MoneyResult): string {
  const { holdings: h, spending: s } = d;
  const blocks: unknown[][][] = [
    [
      ["Raven Tracer spending report"],
      ["Wallet", d.wallet],
      ["Period", `Last ${d.days} days`, `from ${utc(d.since)}`],
      ["Generated", utc(d.generatedAt)],
      ["Wallet value (USD)", r2(h.totalUsd)],
      ["Spent (USD)", r2(s.totalUsd)],
      ["Came in (USD)", r2(s.inUsd)],
      ["Transactions read", s.txCount, s.truncated ? "history cut short" : ""],
    ],
    [
      ["Holdings"],
      ["Symbol", "Name", "Mint", "Amount", "Price (USD)", "Value (USD)", "24h change %", "Status"],
      ["SOL", "Solana", "SOL", h.sol.amount, h.sol.priceUsd, r2(h.sol.valueUsd), r2(h.sol.change24h), "ok"],
      ...h.tokens.map((t) => [t.symbol, t.name, t.mint, t.amount, t.priceUsd ?? "", r2(t.valueUsd), r2(t.change24h), t.status]),
    ],
    [
      ["Spending by category"],
      ["Category", "Spent (USD)", "Payments"],
      ...s.byCategory.map((c) => [catLabel(c.id), r2(c.usd), c.count]),
    ],
    [
      ["Tokens bought"],
      ["Symbol", "Name", "Mint", "Spent (USD)", "Sold back (USD)", "Still held (USD)", "Buys"],
      ...s.tokens.map((t) => [t.symbol, t.name, t.mint, r2(t.spentUsd), r2(t.soldUsd), r2(t.heldUsd), t.buys]),
    ],
    [
      ["Who you paid"],
      ["Address", "Name", "Exchange", "Sent (USD)", "Payments"],
      ...s.recipients.map((x) => [x.address, x.name ?? "", x.isExchange ? "yes" : "", r2(x.usd), x.count]),
    ],
    [
      ["Biggest payments"],
      ["Date (UTC)", "Category", "What", "USD", "Estimated price", "Signature"],
      ...s.biggest.map((b) => [utc(b.timestamp), catLabel(b.category), b.what, r2(b.usd), b.estimated ? "yes" : "", b.signature]),
    ],
    [
      ["Daily spending"],
      ["Day", "Total (USD)"],
      ...s.daily.map((x) => [x.day, r2(x.total)]),
    ],
    [["Price data provided by CoinGecko (coingecko.com). Information only, not tax advice."]],
  ];
  return blocks.map(csvRows).join("\r\n\r\n");
}

/** Spending page as a printable document (Save as PDF from the print dialog). */
export function moneyHtml(d: MoneyResult, pageUrl: string): string {
  const { holdings: h, spending: s } = d;
  const cats = [...s.byCategory].filter((c) => c.usd > 0).sort((a, b) => b.usd - a.usd);
  const body = `
<div class="stats">
  <div class="stat">Wallet value<b>${esc(usd(h.totalUsd))}</b></div>
  <div class="stat">Spent, last ${d.days} days<b>${esc(usd(s.totalUsd))}</b></div>
  <div class="stat">Came in<b>${esc(usd(s.inUsd))}</b></div>
  <div class="stat">Transactions read<b>${s.txCount}</b></div>
</div>
${s.truncated ? `<p class="note">History was cut short: older activity in this period isn't counted.</p>` : ""}

<h2>Where the money went</h2>
${
  cats.length
    ? table(
        ["Category", { t: "Spent", num: true }, { t: "Share", num: true }, { t: "Payments", num: true }],
        cats.map((c) => [esc(catLabel(c.id)), esc(usd(c.usd)), share(c.usd, s.totalUsd), String(c.count)]),
        [1, 2, 3],
      )
    : `<p class="muted">No spending found in this period.</p>`
}

${
  s.tokens.length
    ? `<h2>Tokens bought</h2>${table(
        ["Token", { t: "Spent", num: true }, { t: "Sold back", num: true }, { t: "Still held", num: true }, { t: "Buys", num: true }],
        s.tokens.map((t) => [
          `${esc(t.symbol)} <span class="muted">${esc(t.name)}</span>`,
          esc(usd(t.spentUsd)),
          esc(usd(t.soldUsd)),
          t.heldUsd == null ? "n/a" : esc(usd(t.heldUsd)),
          String(t.buys),
        ]),
        [1, 2, 3, 4],
      )}`
    : ""
}

<h2>What the wallet holds</h2>
${table(
  ["Token", { t: "Amount", num: true }, { t: "Price", num: true }, { t: "Value", num: true }, "Note"],
  [
    ["SOL", esc(amount(h.sol.amount)), esc(usd(h.sol.priceUsd)), esc(usd(h.sol.valueUsd)), ""],
    ...h.tokens.map((t) => [
      `${esc(t.symbol)} <span class="muted">${esc(t.name)}</span>`,
      esc(amount(t.amount)),
      t.priceUsd == null ? "n/a" : esc(usd(t.priceUsd)),
      t.valueUsd == null ? "n/a" : esc(usd(t.valueUsd)),
      t.status === "illiquid" ? "Too little liquidity to sell" : t.status === "unknown" ? "No price data" : "",
    ]),
  ],
  [1, 2, 3],
)}
${h.nftCount ? `<p class="muted">Plus ${h.nftCount} NFT${h.nftCount === 1 ? "" : "s"} (not valued).</p>` : ""}

${
  s.recipients.length
    ? `<h2>Who you paid</h2>${table(
        ["Address", "Name", { t: "Sent", num: true }, { t: "Payments", num: true }],
        s.recipients.map((x) => [
          `<span class="mono">${esc(x.address)}</span>`,
          esc(x.name ?? (x.isExchange ? "Exchange" : "Unrecognized wallet")),
          esc(usd(x.usd)),
          String(x.count),
        ]),
        [2, 3],
      )}`
    : ""
}

${
  s.biggest.length
    ? `<h2>Biggest payments</h2>${table(
        ["Date", "Category", "What", { t: "USD", num: true }, "Signature"],
        s.biggest.map((b) => [
          esc(utc(b.timestamp)),
          esc(catLabel(b.category)),
          esc(b.what),
          esc(usd(b.usd)) + (b.estimated ? "*" : ""),
          `<span class="mono">${esc(b.signature)}</span>`,
        ]),
        [3],
      )}<p class="muted">* valued at today's price, not the price at the time.</p>`
    : ""
}
<p class="muted">SOL is valued at the hourly price when each payment happened; other tokens at today's price.${
    s.unpricedCount ? ` ${s.unpricedCount} payments in tokens with no price aren't counted.` : ""
  }</p>`;

  return reportDocument({
    title: "Spending report",
    subtitle: `Wallet <span class="mono">${esc(d.wallet)}</span> · last ${d.days} days (since ${esc(utc(d.since))})`,
    url: pageUrl,
    body,
  });
}
