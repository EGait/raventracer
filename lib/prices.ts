import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache";
import { isStable, SOL_MINT } from "@/lib/tokens";
import type { PriceSourceName } from "@/lib/trace/types";

/**
 * Prices for loss estimates, behind one small interface so sources can be swapped.
 *  - now: CoinGecko onchain token prices first; Jupiter Price API v3 (free, keyless) fills any gaps.
 *  - at:  CoinGecko only for now (COINGECKO_API_KEY): the coin's own chart, else its top pool's hourly candles.
 *         When that key goes away, `at` returns null and the page falls back to today's price, labeled as such.
 */
const WSOL = "So11111111111111111111111111111111111111112";
const FOREVER = 10 * 365 * 86400;

/** Our native-SOL marker maps to the wrapped SOL mint, which every price source knows. */
const priceMint = (mint: string) => (mint === SOL_MINT ? WSOL : mint);

async function getJson<T>(url: string, headers: Record<string, string> = {}, timeoutMs = 8_000): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { accept: "application/json", ...headers }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function coingecko(): { base: string; headers: Record<string, string> } | null {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return null;
  // Paid keys use the pro host; a Demo key would be refused there (error 10011), so COINGECKO_PLAN=demo forces it.
  const demo = process.env.COINGECKO_PLAN?.trim().toLowerCase() === "demo";
  return demo
    ? { base: "https://api.coingecko.com/api/v3", headers: { "x-cg-demo-api-key": key } }
    : { base: "https://pro-api.coingecko.com/api/v3", headers: { "x-cg-pro-api-key": key } };
}

/** USD price now for each mint that has one. Missing mints have no reliable price. */
export async function pricesNow(mints: string[]): Promise<Record<string, { usd: number; source: PriceSourceName }>> {
  const out: Record<string, { usd: number; source: PriceSourceName }> = {};
  const unique = [...new Set(mints)];
  const want = unique.map(priceMint);
  const key = `pricenow:v2:${[...new Set(want)].sort().join(",")}`;
  const cached = await cacheGet<typeof out>(key, 300);
  if (cached) return cached;

  // CoinGecko first (onchain prices for any Solana token), then Jupiter for anything it doesn't price.
  const cg = coingecko();
  const fromCg: Record<string, number> = {};
  const wantUnique = [...new Set(want)];
  if (cg) {
    for (let i = 0; i < wantUnique.length; i += 30) {
      const ids = wantUnique.slice(i, i + 30).join(",");
      const r = await getJson<{ data: { attributes: { token_prices: Record<string, string | null> } } }>(
        `${cg.base}/onchain/simple/networks/solana/token_price/${ids}`,
        cg.headers,
      );
      for (const [m, v] of Object.entries(r?.data.attributes.token_prices ?? {})) {
        const n = Number(v);
        if (v != null && Number.isFinite(n) && n > 0) fromCg[m] = n;
      }
    }
  }

  const missing = wantUnique.filter((m) => fromCg[m] === undefined);
  const jupKey = process.env.JUPITER_API_KEY;
  const jupBase = jupKey ? "https://api.jup.ag/price/v3" : "https://lite-api.jup.ag/price/v3";
  const found: Record<string, number> = {};
  for (let i = 0; i < missing.length; i += 50) {
    const ids = missing.slice(i, i + 50).join(",");
    const r = await getJson<Record<string, { usdPrice?: number }>>(`${jupBase}?ids=${ids}`, jupKey ? { "x-api-key": jupKey } : {});
    for (const [m, v] of Object.entries(r ?? {})) if (typeof v?.usdPrice === "number") found[m] = v.usdPrice;
  }

  for (const m of unique) {
    const pm = priceMint(m);
    if (fromCg[pm] !== undefined) out[m] = { usd: fromCg[pm], source: "coingecko" };
    else if (found[pm] !== undefined) out[m] = { usd: found[pm], source: "jupiter" };
  }
  await cacheSet(key, out);
  return out;
}

/** Point nearest `tsMs` in a list of [ms, price] pairs, if one is within `maxGapMs`. */
function nearest(points: [number, number][], tsMs: number, maxGapMs: number): number | null {
  let best: [number, number] | null = null;
  for (const p of points) if (!best || Math.abs(p[0] - tsMs) < Math.abs(best[0] - tsMs)) best = p;
  return best && Math.abs(best[0] - tsMs) <= maxGapMs ? best[1] : null;
}

/** USD price of `mint` near `ts` (unix seconds). Past prices never change, so hits are cached for good. */
export async function priceAt(mint: string, ts: number): Promise<{ usd: number; source: PriceSourceName } | null> {
  if (isStable(mint)) return { usd: 1, source: "pegged" };
  const cg = coingecko();
  if (!cg) return null;

  const pm = priceMint(mint);
  const hour = Math.floor(ts / 3600) * 3600;
  const key = `priceat:v1:${pm}:${hour}`;
  const missKey = `priceat-miss:v1:${pm}:${hour}`;
  const cached = await cacheGet<{ usd: number; source: PriceSourceName }>(key, FOREVER);
  if (cached) return cached;
  if (await cacheGet<{ none: true }>(missKey, 86400)) return null;

  let result: { usd: number; source: PriceSourceName } | null = null;
  /** Only remember a miss when CoinGecko actually answered, not when it was down or rate limiting. */
  let answered = false;

  // 1. Listed coins: CoinGecko's own chart around that hour.
  const chart = await getJson<{ prices?: [number, number][] }>(
    `${cg.base}/coins/solana/contract/${pm}/market_chart/range?vs_currency=usd&from=${hour - 7200}&to=${hour + 7200}`,
    cg.headers,
  );
  const fromChart = chart?.prices?.length ? nearest(chart.prices, ts * 1000, 3 * 3600_000) : null;
  if (fromChart != null) result = { usd: fromChart, source: "coingecko" };

  // 2. Unlisted tokens: hourly candles from the token's top pool (GeckoTerminal data via CoinGecko).
  if (!result) {
    const pools = await getJson<{ data?: { attributes: { address: string } }[] }>(
      `${cg.base}/onchain/networks/solana/tokens/${pm}/pools?page=1`,
      cg.headers,
    );
    if (pools) answered = true;
    const pool = pools?.data?.[0]?.attributes.address;
    if (pool) {
      const ohlcv = await getJson<{ data?: { attributes: { ohlcv_list: number[][] } } }>(
        `${cg.base}/onchain/networks/solana/pools/${pool}/ohlcv/hour?before_timestamp=${hour + 3600}&limit=3&token=${pm}`,
        cg.headers,
      );
      // Candles are [unix seconds, open, high, low, close, volume]; use the close nearest the transfer.
      const points = (ohlcv?.data?.attributes.ohlcv_list ?? []).map((c) => [c[0] * 1000, c[4]] as [number, number]);
      const v = nearest(points, ts * 1000, 3 * 3600_000);
      if (v != null) result = { usd: v, source: "geckoterminal" };
    }
  }

  // Cache misses for a day only: a token can get its first pool later.
  if (result) await cacheSet(key, result);
  else if (answered) await cacheSet(missKey, { none: true });
  return result;
}
