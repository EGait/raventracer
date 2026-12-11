/** Browser-only helpers for the Download buttons. Nothing here leaves the browser. */

/** One CSV cell: quoted when needed, and guarded against spreadsheet formula injection. */
function cell(v: unknown): string {
  if (v == null) return "";
  let s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function csvRows(rows: unknown[][]): string {
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

/** Saves text as a file. CSV gets a BOM so Excel reads it as UTF-8. */
export function downloadText(filename: string, text: string, mime: string) {
  const bom = mime.startsWith("text/csv") ? "﻿" : "";
  const url = URL.createObjectURL(new Blob([bom + text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the browser's print dialog for a standalone HTML document, where "Save as PDF" makes the file. */
export function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  if (doc.readyState === "complete") setTimeout(go, 50);
  else frame.onload = () => setTimeout(go, 50);
}

export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const utc = (ts: number) => new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";

/** A printable report page: plain, light, black-and-white friendly. */
export function reportDocument(opts: { title: string; subtitle: string; url: string; body: string }): string {
  const generated = new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC";
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(opts.title)}</title>
<style>
  @page { margin: 16mm 14mm; }
  * { box-sizing: border-box; }
  body { font: 11px/1.45 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #111; margin: 0; }
  header { border-bottom: 2px solid #e5484d; padding-bottom: 8px; margin-bottom: 14px; }
  .brand { color: #e5484d; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; font-size: 10px; }
  h1 { font-size: 20px; margin: 4px 0 2px; }
  h2 { font-size: 13px; margin: 18px 0 6px; break-after: avoid; }
  .sub, .muted { color: #555; }
  .mono { font-family: ui-monospace, Consolas, monospace; font-size: 9.5px; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid #ddd; vertical-align: top; }
  th { background: #f4f4f5; font-weight: 600; font-size: 10px; }
  tr { break-inside: avoid; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .stats { display: flex; gap: 8px; flex-wrap: wrap; }
  .stat { border: 1px solid #ddd; border-radius: 6px; padding: 6px 10px; min-width: 120px; }
  .stat b { display: block; font-size: 15px; }
  .note { border-left: 3px solid #e5a000; background: #fff8e6; padding: 6px 10px; margin: 10px 0; }
  footer { margin-top: 20px; border-top: 1px solid #ddd; padding-top: 8px; color: #555; font-size: 9.5px; }
</style></head><body>
<header>
  <div class="brand">Raven Tracer</div>
  <h1>${esc(opts.title)}</h1>
  <div class="sub">${opts.subtitle}</div>
  <div class="muted">Generated ${esc(generated)} · Live version: <span class="mono">${esc(opts.url)}</span></div>
</header>
${opts.body}
<footer>
  Raven Tracer reads public Solana blockchain data. This document is information only: not legal, financial or tax
  advice, and not proof of wrongdoing. Labels and prices come from third-party sources and can be wrong or out of date.
  Price data provided by CoinGecko (coingecko.com).
</footer>
</body></html>`;
}

export function table(head: (string | { t: string; num: true })[], rows: string[][], numCols: number[] = []): string {
  const th = head
    .map((h) => (typeof h === "string" ? `<th>${esc(h)}</th>` : `<th class="num">${esc(h.t)}</th>`))
    .join("");
  const tr = rows
    .map((r) => `<tr>${r.map((c, i) => `<td${numCols.includes(i) ? ' class="num"' : ""}>${c}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
}
