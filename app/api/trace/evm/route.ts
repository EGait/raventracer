import { NextResponse, type NextRequest } from "next/server";
import { cacheGet, cacheSet } from "@/lib/cache";
import type { EvmCache } from "@/lib/evm/source";
import { traceEvm, type EvmStart } from "@/lib/evm/trace";
import type { EvmTrace } from "@/lib/evm/types";

export const maxDuration = 60;

/** Ethereum handoffs followed per request; the keyless data source is slow, so keep it small. */
const MAX_STARTS = 3;
const BUDGET_MS = 45_000;

const cache: EvmCache = {
  get: <T,>(key: string, ttlSeconds: number) => cacheGet<T>(key, ttlSeconds),
  set: cacheSet,
};

const isAddress = (v: unknown): v is string => typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);
const isTxHash = (v: unknown): v is string => typeof v === "string" && /^0x[0-9a-fA-F]{64}$/.test(v);

/**
 * POST /api/trace/evm  { starts: { address, txHash?, since, sourceSignature }[] }
 * Runs after a Solana trace: follows funds that a bridge delivered on Ethereum. Kept out of /api/trace
 * so the Solana trace keeps its whole time budget.
 */
export async function POST(req: NextRequest) {
  let body: { starts?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const starts: EvmStart[] = (Array.isArray(body.starts) ? body.starts : [])
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .filter((s) => isAddress(s.address) && typeof s.since === "number" && Number.isFinite(s.since) && typeof s.sourceSignature === "string")
    .map((s) => ({
      address: (s.address as string).toLowerCase(),
      txHash: isTxHash(s.txHash) ? s.txHash : undefined,
      since: s.since as number,
      sourceSignature: (s.sourceSignature as string).slice(0, 100),
    }))
    .slice(0, MAX_STARTS);

  const deadline = Date.now() + BUDGET_MS;
  const traces: EvmTrace[] = [];
  // One at a time: they share the keyless source's rate limit.
  for (const start of starts) {
    try {
      traces.push(await traceEvm(start, deadline, cache));
    } catch (err) {
      console.error("evm trace failed", start.address, err);
    }
  }
  return NextResponse.json({ traces });
}
