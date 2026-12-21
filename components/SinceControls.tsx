"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { track } from "@/lib/analytics";

function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
}

/** Re-runs the trace for `wallet` from an earlier start date. */
export function SinceControls({ wallet }: { wallet: string }) {
  const router = useRouter();
  const [date, setDate] = useState("");
  const go = (since: string) => {
    track("trace_start", { source: "date_shortcut", has_date: true });
    router.push(`/trace/${wallet}?since=${since}`);
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
      <button type="button" onClick={() => go(daysAgoIso(30))} className="rounded-md border border-border px-3 py-1.5 hover:border-accent">
        Search last 30 days
      </button>
      <button type="button" onClick={() => go(daysAgoIso(90))} className="rounded-md border border-border px-3 py-1.5 hover:border-accent">
        Search last 90 days
      </button>
      <span className="text-muted">or from</span>
      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="rounded-md border border-border bg-background px-2 py-1"
        aria-label="Start date"
      />
      <button
        type="button"
        disabled={!date}
        onClick={() => go(date)}
        className="rounded-md bg-accent px-3 py-1.5 font-semibold text-white disabled:opacity-40"
      >
        Trace
      </button>
    </div>
  );
}
