"use client";

import { track } from "@/lib/analytics";
import { downloadText, printHtml } from "@/lib/export/download";

/**
 * "Download PDF" opens the print dialog on a clean report (choose Save as PDF); "Download CSV" saves the rows.
 * Both are built in the browser from data already on the page: nothing is sent anywhere.
 */
export function DownloadButtons({ report, filename, csv, html, note }: {
  /** Which report this is, for analytics. */
  report: "trace" | "spending";
  filename: string;
  csv: () => string;
  html: () => string;
  note?: string;
}) {
  const btn =
    "inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:border-accent hover:text-accent";
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <button type="button" className={btn} onClick={() => {
          track("report_download", { format: "pdf", report });
          printHtml(html());
        }}>
        <span aria-hidden="true">↓</span> Download PDF
      </button>
      <button type="button" className={btn} onClick={() => {
          track("report_download", { format: "csv", report });
          downloadText(`${filename}.csv`, csv(), "text/csv;charset=utf-8");
        }}>
        <span aria-hidden="true">↓</span> Download CSV
      </button>
      {note && <span className="text-xs text-muted">{note}</span>}
    </div>
  );
}
