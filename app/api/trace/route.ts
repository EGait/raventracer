import { NextResponse, type NextRequest } from "next/server";
import { cacheGet, cacheSet } from "@/lib/cache";
import { isSolanaAddress } from "@/lib/solana";
import { runTrace } from "@/lib/trace/engine";
import type { TraceResult } from "@/lib/trace/types";

export const maxDuration = 60;

/**
 * The example traces on the home page (app/page.tsx), as wallet:since. Most visitors try these, so a finished
 * one is kept for a week instead of the usual 10 minutes: they open in seconds instead of ~30s on the free
 * Helius plan. Only a complete result is kept, so a run that hit the rate limit is simply tried again next time.
 */
const EXAMPLES = new Set([
  "J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG:1777334400",
  "9dpS81HNtoVnQFQPwZwKTbC5FgSSGofujaqVMSMPjQGg:1796989571",
]);
const EXAMPLE_TTL_SECONDS = 7 * 24 * 3600;
const complete = (t: TraceResult) => !t.stats.fetchFailed && !t.stats.truncated;

/** GET /api/trace?wallet=<address>&since=<unix seconds | ISO date> */
export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  if (!isSolanaAddress(wallet)) {
    return NextResponse.json({ error: "Invalid Solana address." }, { status: 400 });
  }

  let since: number | undefined;
  const sinceParam = req.nextUrl.searchParams.get("since");
  if (sinceParam) {
    const n = /^\d+$/.test(sinceParam) ? Number(sinceParam) : Math.floor(Date.parse(sinceParam) / 1000);
    if (!Number.isFinite(n) || n <= 0) {
      return NextResponse.json({ error: "Invalid start time." }, { status: 400 });
    }
    since = n;
  }

  const exampleKey = since !== undefined && EXAMPLES.has(`${wallet}:${since}`) ? `trace:example:v1:${wallet}:${since}` : null;
  if (exampleKey) {
    const saved = await cacheGet<TraceResult>(exampleKey, EXAMPLE_TTL_SECONDS).catch(() => null);
    if (saved) return NextResponse.json(saved);
  }

  try {
    const result = await runTrace(wallet, since);
    if (exampleKey && complete(result)) await cacheSet(exampleKey, result).catch(() => {});
    return NextResponse.json(result);
  } catch (err) {
    console.error("trace failed", err);
    return NextResponse.json({ error: "Trace failed. Try again in a minute." }, { status: 502 });
  }
}
