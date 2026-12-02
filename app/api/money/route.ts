import { NextResponse, type NextRequest } from "next/server";
import { MONEY_CONFIG } from "@/lib/money/config";
import { runMoney } from "@/lib/money/engine";
import { isSolanaAddress } from "@/lib/solana";

export const maxDuration = 60;

/** GET /api/money?wallet=<address>&days=<7|30|90> */
export async function GET(req: NextRequest) {
  const wallet = req.nextUrl.searchParams.get("wallet")?.trim() ?? "";
  if (!isSolanaAddress(wallet)) {
    return NextResponse.json({ error: "Invalid Solana address." }, { status: 400 });
  }
  const daysParam = Number(req.nextUrl.searchParams.get("days") ?? MONEY_CONFIG.periods[0]);
  const days = (MONEY_CONFIG.periods as readonly number[]).includes(daysParam) ? daysParam : MONEY_CONFIG.periods[0];

  try {
    return NextResponse.json(await runMoney(wallet, days));
  } catch (err) {
    console.error("money failed", err);
    const msg = err instanceof Error && err.message.includes("COINGECKO_API_KEY")
      ? "Prices are unavailable: the CoinGecko API key isn't set up."
      : "Couldn't load this wallet. Try again in a minute.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
