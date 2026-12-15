import { EVM_STOP_TEXT, STOP_TEXT, bridgeLossTo, handoffRoute, handoffStatus, labelText, traceCounts, traceHandoffs } from "@/components/trace/labels";
import { csvRows, esc, reportDocument, table, utc } from "@/lib/export/download";
import { etherscanTx, type EvmNode, type EvmTrace } from "@/lib/evm/types";
import { formatAmount, tokenSymbol } from "@/lib/tokens";
import type { TokenReport, TraceNode, TraceResult } from "@/lib/trace/types";

const r2 = (n: number | null | undefined) => (n == null ? "" : Math.round(n * 100) / 100);
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function symbol(mint: string, report: TokenReport | null) {
  return report?.tokens[mint]?.symbol || tokenSymbol(mint);
}

function nodeLabel(n: TraceNode | undefined): string {
  if (!n) return "";
  if (n.isVictim) return "Starting wallet";
  const l = labelText(n);
  if (l) return l;
  if (n.hints?.some((h) => h.category === "exchange_deposit")) return "Likely exchange deposit (pattern, not confirmed)";
  return "Unlabeled";
}

function received(n: TraceNode, report: TokenReport | null) {
  return Object.entries(n.received)
    .map(([mint, amt]) => formatAmount(amt, mint).replace(/\S+$/, symbol(mint, report)))
    .join(", ");
}

const fmtEvm = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 6 : 2 });

function evmNodeLabel(n: EvmNode | undefined): string {
  if (!n?.label) return "Unlabeled";
  return n.label.source === "Blockscout" ? `${n.label.name} (Blockscout tag)` : n.label.name;
}

/** USD value at the time of theft for a first-hop transfer, keyed by signature + recipient + mint. */
function lossIndex(report: TokenReport | null) {
  const m = new Map<string, number | null>();
  for (const it of report?.loss.items ?? []) m.set(`${it.signature}:${it.to}:${it.mint}`, it.usdAtTheft);
  return m;
}

/** Every traced transfer, one row each: what an exchange or investigator would want in a spreadsheet. */
export function traceCsv(t: TraceResult, report: TokenReport | null, evm: EvmTrace[] = []): string {
  const nodes = new Map(t.nodes.map((n) => [n.address, n]));
  const loss = lossIndex(report);
  // A bridge exit is a row too: "To" is the destination on the other chain, when the bridge said.
  const bridgeRows = traceHandoffs(t).map(({ from, h }) => [
    utc(h.timestamp),
    from.hop + 1,
    from.address,
    nodeLabel(from),
    h.dest?.address ?? "",
    [
      `Bridge: ${handoffRoute(h)}`,
      handoffStatus(h),
      h.resolvedBy ? `via ${h.resolvedBy}` : "",
      h.dest?.txHash ? `destination tx ${h.dest.txHash}` : "",
    ]
      .filter(Boolean)
      .join(". "),
    symbol(h.mint, report),
    h.mint,
    h.amount,
    r2(loss.get(`${h.srcSignature}:${bridgeLossTo(h)}:${h.mint}`)),
    h.srcSignature,
    `https://solscan.io/tx/${h.srcSignature}`,
  ]);
  return csvRows([
    ["Date (UTC)", "Hop", "From", "From label", "To", "To label", "Token", "Mint", "Amount", "USD at the time", "Signature", "Explorer"],
    ...t.edges.map((e) => [
      utc(e.timestamp),
      e.hop,
      e.from,
      nodeLabel(nodes.get(e.from)),
      e.to,
      nodeLabel(nodes.get(e.to)),
      e.kind === "NFT" ? "NFT" : symbol(e.mint, report),
      e.mint,
      e.amount,
      r2(loss.get(`${e.signature}:${e.to}:${e.mint}`)),
      e.signature,
      `https://solscan.io/tx/${e.signature}`,
    ]),
    ...bridgeRows,
    // Ethereum transfers after a bridge: "Hop" continues as "ETH n"; Explorer is Etherscan.
    ...evm.flatMap((et) => {
      const en = new Map(et.nodes.map((n) => [n.address, n]));
      return et.edges.map((e) => [
        utc(e.timestamp),
        `ETH ${e.hop}`,
        e.from,
        e.hop === 1 ? "Bridge destination (Ethereum)" : evmNodeLabel(en.get(e.from)),
        e.to,
        `${evmNodeLabel(en.get(e.to))}${en.get(e.to)?.stop ? ` [${EVM_STOP_TEXT[en.get(e.to)!.stop!]}]` : ""}`,
        e.symbol,
        e.token,
        e.amount,
        "",
        e.hash,
        etherscanTx(e.hash),
      ]);
    }),
  ]);
}

/** The trace as a printable document for an exchange, the police or your own records. */
export function traceHtml(t: TraceResult, report: TokenReport | null, pageUrl: string, evm: EvmTrace[] = []): string {
  const nodes = new Map(t.nodes.map((n) => [n.address, n]));
  const loss = lossIndex(report);
  const exchanges = t.endpoints.filter((n) => n.label?.labelType === "exchange");
  const deposits = t.nodes.filter((n) => n.hints?.some((h) => h.category === "exchange_deposit"));
  const lossTotal = report?.loss;
  const handoffs = traceHandoffs(t);
  const counts = traceCounts(t, evm);

  const stats =`<div class="stats">
  <div class="stat">Transfers traced<b>${counts.transfers}</b></div>
  <div class="stat">Wallets reached<b>${counts.wallets}</b></div>
  <div class="stat">Endpoints<b>${counts.endpoints}</b></div>
  ${lossTotal && lossTotal.totalAtTheft > 0 ? `<div class="stat">Taken, value at the time<b>${esc(usd(lossTotal.totalAtTheft))}</b></div>` : ""}
</div>`;

  const notes = [
    t.stats.truncated ? `This trace hit its size or time limit (${t.config.maxWallets} wallets), so some branches were not followed.` : "",
    t.stats.fetchFailed ? `${t.stats.fetchFailed} wallet(s) couldn't be fetched; rerun the trace for a fuller picture.` : "",
    lossTotal?.unpricedAtTheft ? `${lossTotal.unpricedAtTheft} transfer(s) had no price at the time and aren't in the total.` : "",
  ]
    .filter(Boolean)
    .map((n) => `<p class="note">${esc(n)}</p>`)
    .join("");

  const exchangeSection =
    exchanges.length || deposits.length
      ? `<h2>Funds reached an exchange: who to contact</h2>
<p>Report each address below to that exchange's support or security team, with this document and the transaction
signatures. Exchanges can freeze deposits, but only if they hear about it quickly.</p>
${table(
  ["Exchange / pattern", "Address", "Received"],
  [
    ...exchanges.map((n) => [esc(n.label!.name), `<span class="mono">${esc(n.address)}</span>`, esc(received(n, report))]),
    ...deposits.map((n) => [
      "Likely exchange deposit (Raven Tracer pattern, not a confirmed label)",
      `<span class="mono">${esc(n.address)}</span>`,
      esc(received(n, report)),
    ]),
  ],
)}`
      : "";

  const endpoints = `<h2>Where the funds ended up</h2>
<p class="muted">"Unlabeled" means we can't identify the wallet, not that it's safe.${
    handoffs.length
      ? " Rows with a chain name are funds that left Solana through a bridge: where the bridge's own records say they went. Funds that arrived on Ethereum are followed below; other chains aren't followed yet."
      : ""
  }</p>
${table(
  ["Wallet", { t: "Hop", num: true }, "Label", "Received", "Status"],
  [
    ...t.endpoints.map((n) => [
      `<span class="mono">${esc(n.address)}</span>`,
      String(n.hop),
      esc(nodeLabel(n)) + (n.label?.reasonCodes.length ? ` <span class="muted">(${esc(n.label.reasonCodes.join(", "))})</span>` : ""),
      esc(received(n, report)),
      esc(n.stop ? STOP_TEXT[n.stop] : ""),
    ]),
    ...handoffs.map(({ from, h }) => [
      h.dest ? `<span class="mono">${esc(h.dest.address)}</span>` : `<span class="muted">Not known yet</span>`,
      String(from.hop + 1),
      esc(handoffRoute(h)),
      esc(`${formatAmount(h.amount, h.mint).replace(/\S+$/, symbol(h.mint, report))} sent from `) +
        `<span class="mono">${esc(from.address)}</span>`,
      esc(handoffStatus(h)) +
        (h.resolvedBy ? ` <span class="muted">(via ${esc(h.resolvedBy)})</span>` : "") +
        `<br><span class="muted">Solana tx</span> <span class="mono">${esc(h.srcSignature)}</span>` +
        (h.dest?.txHash
          ? `<br><span class="muted">${esc(h.dest.chain)} tx</span> <span class="mono">${esc(h.dest.txHash)}</span>`
          : ""),
    ]),
  ],
  [1],
)}`;

  const timeline = `<h2>Every transfer, in order</h2>
${table(
  ["Date (UTC)", { t: "Hop", num: true }, "From → To", { t: "Amount", num: true }, { t: "USD then", num: true }, "Signature"],
  t.edges.map((e) => {
    const v = loss.get(`${e.signature}:${e.to}:${e.mint}`);
    const to = nodes.get(e.to);
    return [
      esc(utc(e.timestamp)),
      String(e.hop),
      `<span class="mono">${esc(e.from)}</span><br>→ <span class="mono">${esc(e.to)}</span>${
        to && nodeLabel(to) !== "Unlabeled" ? ` <span class="muted">(${esc(nodeLabel(to))})</span>` : ""
      }`,
      e.kind === "NFT" ? "NFT" : esc(formatAmount(e.amount, e.mint).replace(/\S+$/, symbol(e.mint, report))),
      v == null ? "" : esc(usd(v)),
      `<span class="mono">${esc(e.signature)}</span>`,
    ];
  }),
  [1, 3, 4],
)}`;

  const evmSection = evm.length
    ? `<h2>Followed on Ethereum</h2>
<p class="muted">Funds a bridge delivered to Ethereum, followed in the same token only. Names are public Blockscout tags;
"Unlabeled" means we can't identify the address, not that it's safe.</p>
${evm
  .map((et) => {
    const en = new Map(et.nodes.map((n) => [n.address, n]));
    const sym = new Map(et.edges.map((e) => [e.token, e.symbol]));
    for (const f of et.followed) sym.set(f.token, f.symbol);
    const recv = (n: EvmNode) =>
      Object.entries(n.received)
        .map(([k, v]) => `${fmtEvm(v)} ${sym.get(k) ?? "token"}`)
        .join(" + ");
    return `<p>From <span class="mono">${esc(et.start)}</span>, following ${esc(et.followed.map((f) => f.symbol).join(" and ") || "the bridged funds")}.</p>
${
  et.edges.length
    ? table(
        ["Date (UTC)", { t: "Hop", num: true }, "From → To", { t: "Amount", num: true }, "Transaction"],
        et.edges.map((e) => {
          const to = en.get(e.to);
          return [
            esc(utc(e.timestamp)),
            String(e.hop),
            `<span class="mono">${esc(e.from)}</span><br>→ <span class="mono">${esc(e.to)}</span>${
              to?.label ? ` <span class="muted">(${esc(evmNodeLabel(to))})</span>` : ""
            }`,
            esc(`${fmtEvm(e.amount)} ${e.symbol}`),
            `<span class="mono">${esc(e.hash)}</span>`,
          ];
        }),
        [1, 3],
      ) +
      table(
        ["Ended at", { t: "Hop", num: true }, "Label", "Received", "Status"],
        et.endpoints.map((n) => [
          `<span class="mono">${esc(n.address)}</span>`,
          String(n.hop),
          esc(evmNodeLabel(n)),
          esc(n.hop === 0 ? "" : recv(n)),
          esc(n.stop ? EVM_STOP_TEXT[n.stop] : ""),
        ]),
        [1],
      )
    : `<p class="muted">No traced funds have moved on from this address yet.</p>`
}`;
  })
  .join("")}`
    : "";

  const flagged = report
    ? Object.values(report.tokens).filter((r) => r.flags.length)
    : [];
  const tokenSection = flagged.length
    ? `<h2>Token checks</h2>${table(
        ["Token", "Findings"],
        flagged.map((r) => [
          `${esc(r.symbol ?? tokenSymbol(r.mint))}<br><span class="mono">${esc(r.mint)}</span>`,
          r.flags.map(esc).join("<br>"),
        ]),
      )}`
    : "";

  const empty = !t.edges.length && !handoffs.length
    ? `<p class="note">No outgoing transfers found since ${esc(utc(t.since))}. If the drain happened earlier, rerun the trace with an earlier start date.</p>`
    : "";

  return reportDocument({
    title: "Stolen funds trace",
    subtitle: `Starting wallet <span class="mono">${esc(t.victim)}</span> · transfers since ${esc(utc(t.since))} · up to ${t.config.maxHops} hops`,
    url: pageUrl,
    body: `${stats}${notes}${empty}${exchangeSection}${t.edges.length || handoffs.length ? endpoints + evmSection + timeline : ""}${tokenSection}
<p class="muted">Onchain analysis, not legal proof. Wallets are linked to the flow by transfers only. Swaps inside a
wallet (${t.stats.swapsSeen}), marketplace activity (${t.stats.marketplaceSeen}) and ${t.stats.dustSkipped} dust transfers
were not followed.</p>`,
  });
}
