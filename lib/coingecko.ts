import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache";

/**
 * CoinGecko API client. Set COINGECKO_API_KEY. COINGECKO_PLAN=pro or =demo forces the plan;
 * left empty, the client starts on the Demo API and switches to Pro the first time CoinGecko
 * answers that the key is a paid one (error_code 10010).
 * Keys stay server-side: this module never reaches the browser.
 */
let detectedPro = false;

function config() {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set");
  const plan = process.env.COINGECKO_PLAN?.trim().toLowerCase();
  const pro = plan === "pro" || (plan !== "demo" && detectedPro);
  return {
    base: pro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3",
    header: pro ? "x-cg-pro-api-key" : "x-cg-demo-api-key",
    key,
    /** Max token addresses per onchain multi-token call. */
    batch: pro ? 50 : 30,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function cg<T>(path: string, cacheKey: string): Promise<T> {
  const cached = await cacheGet<T>(cacheKey);
  if (cached) return cached;

  for (let attempt = 0; attempt < 3; attempt++) {
    const { base, header, key } = config();
    const res = await fetch(`${base}${path}`, {
      headers: { [header]: key, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) {
      const body = (await res.json()) as T;
      await cacheSet(cacheKey, body);
      return body;
    }
    // A paid key sent to the Demo API is refused with error_code 10010: switch to Pro and retry.
    if (res.status === 400 && !detectedPro && !process.env.COINGECKO_PLAN?.trim()) {
      const body = (await res.json().catch(() => null)) as { error_code?: number } | null;
      if (body?.error_code === 10010) {
        detectedPro = true;
        continue;
      }
    }
    if (res.status === 429 || res.status >= 500) {
      await sleep(800 * 2 ** attempt);
      continue;
    }
    throw new Error(`CoinGecko ${res.status} for ${path.split("?")[0]}`);
  }
  throw new Error(`CoinGecko rate limited for ${path.split("?")[0]}`);
}

export type TokenInfo = {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  /** Total liquidity across the token's pools. Low liquidity = hard to sell. */
  liquidityUsd: number | null;
  change24h: number | null;
};

type OnchainTokensResponse = {
  data: {
    attributes: {
      address: string;
      name: string;
      symbol: string;
      image_url: string | null;
      price_usd: string | null;
      total_reserve_in_usd: string | null;
    };
  }[];
};

type OnchainPriceResponse = {
  data: {
    attributes: {
      token_prices: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
    };
  };
};

const num = (s: string | null | undefined) => {
  if (s == null) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/**
 * Name, symbol, logo, USD price, pool liquidity and 24h change for Solana token mints,
 * from CoinGecko's onchain (GeckoTerminal) data. Mints CoinGecko doesn't know are absent.
 */
export async function getSolanaTokens(mints: string[]): Promise<Map<string, TokenInfo>> {
  const out = new Map<string, TokenInfo>();
  const unique = [...new Set(mints)];
  const { batch } = config();

  for (let i = 0; i < unique.length; i += batch) {
    const chunk = unique.slice(i, i + batch);
    const ids = chunk.join(",");
    const [tokens, prices] = await Promise.all([
      // A failed batch leaves its tokens unpriced instead of failing the whole page.
      cg<OnchainTokensResponse>(`/onchain/networks/solana/tokens/multi/${ids}`, `cg:tokens:v1:${ids}`).catch(
        (err: Error) => {
          console.error("coingecko tokens batch failed:", err.message);
          return { data: [] } as OnchainTokensResponse;
        },
      ),
      cg<OnchainPriceResponse>(
        `/onchain/simple/networks/solana/token_price/${ids}?include_24hr_price_change=true`,
        `cg:prices:v1:${ids}`,
      ).catch(() => null),
    ]);
    const changes = prices?.data.attributes.h24_price_change_percentage ?? {};
    for (const t of tokens.data) {
      const a = t.attributes;
      out.set(a.address, {
        address: a.address,
        name: a.name,
        symbol: a.symbol,
        imageUrl: a.image_url && !a.image_url.includes("missing") ? a.image_url : null,
        priceUsd: num(a.price_usd),
        liquidityUsd: num(a.total_reserve_in_usd),
        change24h: num(changes[a.address]),
      });
    }
  }
  return out;
}

/** Current SOL price and 24h change. */
export async function getSolPrice(): Promise<{ usd: number; change24h: number | null }> {
  const r = await cg<{ solana: { usd: number; usd_24h_change?: number } }>(
    `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`,
    `cg:solprice:v1`,
  );
  return { usd: r.solana.usd, change24h: r.solana.usd_24h_change ?? null };
}

/**
 * Hourly SOL/USD prices for the last `days` days (CoinGecko returns hourly points for 2–90 days).
 * Returned as [unix ms, usd] pairs, oldest first.
 */
export async function getSolHourlyPrices(days: number): Promise<[number, number][]> {
  const d = Math.min(90, Math.max(2, Math.ceil(days)));
  const hour = Math.floor(Date.now() / 3_600_000);
  const r = await cg<{ prices: [number, number][] }>(
    `/coins/solana/market_chart?vs_currency=usd&days=${d}`,
    `cg:solchart:v1:${d}:${hour}`,
  );
  return r.prices;
}

/** Price at the point nearest `tsMs` in an oldest-first series. */
export function priceAt(series: [number, number][], tsMs: number): number | null {
  if (!series.length) return null;
  let lo = 0;
  let hi = series.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid][0] < tsMs) lo = mid + 1;
    else hi = mid;
  }
  const a = series[Math.max(0, lo - 1)];
  const b = series[lo];
  return Math.abs(a[0] - tsMs) < Math.abs(b[0] - tsMs) ? a[1] : b[1];
}
