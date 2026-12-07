import { NextResponse, type NextRequest } from "next/server";
import { pricesNow, priceAt } from "@/lib/prices";
import { isSolanaAddress } from "@/lib/solana";
import { checkTokens } from "@/lib/tokenRisk";
import { SOL_MINT } from "@/lib/tokens";
import type { LossItem, TokenReport } from "@/lib/trace/types";

export const maxDuration = 60;

const MAX_OUTFLOWS = 200;
const MAX_MINTS = 60;
/** Distinct (token, hour) historical lookups per request. */
const MAX_PRICE_LOOKUPS = 40;

type Outflow = { signature: string; to: string; mint: string; amount: number; timestamp: number };

const isMint = (m: unknown): m is string => typeof m === "string" && (m === SOL_MINT || isSolanaAddress(m));

/**
 * POST /api/trace/tokens  { outflows: Outflow[], mints: string[] }
 * Runs after a trace: token checks for every mint seen, and a loss estimate for the victim's outgoing transfers.
 * Kept out of /api/trace so the trace keeps its whole time budget.
 */
export async function POST(req: NextRequest) {
  let body: { outflows?: unknown; mints?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const outflows = (Array.isArray(body.outflows) ? body.outflows : [])
    .filter(
      (o): o is Outflow =>
        !!o &&
        typeof o === "object" &&
        isMint((o as Outflow).mint) &&
        typeof (o as Outflow).amount === "number" &&
        Number.isFinite((o as Outflow).amount) &&
        typeof (o as Outflow).timestamp === "number" &&
        typeof (o as Outflow).signature === "string" &&
        typeof (o as Outflow).to === "string",
    )
    .slice(0, MAX_OUTFLOWS);
  const mints = [...new Set((Array.isArray(body.mints) ? body.mints : []).filter(isMint))]
    .filter((m) => m !== SOL_MINT)
    .slice(0, MAX_MINTS);

  const lostMints = [...new Set(outflows.map((o) => o.mint))];
  const [tokens, now] = await Promise.all([
    checkTokens(mints, lostMints).catch((err) => {
      console.error("token check failed", err);
      return {};
    }),
    pricesNow(lostMints).catch((err) => {
      console.error("prices now failed", err);
      return {} as Awaited<ReturnType<typeof pricesNow>>;
    }),
  ]);

  // Historical prices: one lookup per token per hour, biggest transfers first.
  const hourKey = (o: Outflow) => `${o.mint}:${Math.floor(o.timestamp / 3600)}`;
  const lookups = new Map<string, Outflow>();
  for (const o of [...outflows].sort((a, b) => b.amount * (now[b.mint]?.usd ?? 0) - a.amount * (now[a.mint]?.usd ?? 0))) {
    if (lookups.size >= MAX_PRICE_LOOKUPS) break;
    if (!lookups.has(hourKey(o))) lookups.set(hourKey(o), o);
  }
  const past = new Map<string, Awaited<ReturnType<typeof priceAt>>>();
  const entries = [...lookups.entries()];
  let i = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (i < entries.length) {
        const [k, o] = entries[i++];
        past.set(k, await priceAt(o.mint, o.timestamp).catch(() => null));
      }
    }),
  );

  const items: LossItem[] = outflows.map((o) => {
    const at = past.get(hourKey(o)) ?? null;
    const n = now[o.mint];
    return {
      ...o,
      usdAtTheft: at ? at.usd * o.amount : null,
      atSource: at?.source ?? null,
      usdNow: n ? n.usd * o.amount : null,
      nowSource: n?.source ?? null,
    };
  });
  const report: TokenReport = {
    tokens,
    loss: {
      items,
      totalAtTheft: items.reduce((s, x) => s + (x.usdAtTheft ?? 0), 0),
      unpricedAtTheft: items.filter((x) => x.usdAtTheft == null).length,
      totalNow: items.reduce((s, x) => s + (x.usdNow ?? 0), 0),
      unpricedNow: items.filter((x) => x.usdNow == null).length,
    },
  };
  return NextResponse.json(report);
}
