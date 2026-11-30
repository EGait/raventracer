import { NextResponse, type NextRequest } from "next/server";
import { isSolanaAddress } from "@/lib/solana";
import { runTrace } from "@/lib/trace/engine";

export const maxDuration = 60;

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

  try {
    const result = await runTrace(wallet, since);
    return NextResponse.json(result);
  } catch (err) {
    console.error("trace failed", err);
    return NextResponse.json({ error: "Trace failed. Try again in a minute." }, { status: 502 });
  }
}
