import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache";
import { knownSymbol } from "@/lib/tokens";
import type { TokenRisk } from "@/lib/trace/types";

/**
 * Free token checks: mint/freeze authority and Token-2022 extensions from Helius RPC (1 credit per 100 mints),
 * plus, for a few key tokens, CoinGecko's onchain token info (trust score, verification, holders, honeypot check)
 * and RugCheck's public risk summary (no key, unpublished limits).
 * Every finding is a "can" or "RugCheck says", never a verdict: big legitimate tokens keep authorities too.
 */
const DAY = 86400;
const RUGCHECK_MAX = 8;

/** Token-2022 extensions that let the issuer take, block or tax holders' tokens. */
const RISKY_EXTENSIONS: Record<string, string> = {
  permanentDelegate: "The issuer can move or burn anyone's tokens (permanent delegate)",
  transferHook: "Every transfer runs the issuer's own program, which can block sales (transfer hook)",
  transferFeeConfig: "The issuer takes a fee on every transfer",
  pausableConfig: "The issuer can pause all transfers",
  nonTransferable: "These tokens can't be transferred at all",
};

/** RugCheck risk names that repeat what the mint account already told us. */
const ONCHAIN_DUPES = /mint authority|freeze authority|permanent control/i;

type ParsedMint = {
  owner: string;
  data?: { parsed?: { type?: string; info?: { mintAuthority?: string | null; freezeAuthority?: string | null; extensions?: { extension: string }[] } } };
} | null;

async function rpc<T>(method: string, params: unknown[] | Record<string, unknown>): Promise<T | null> {
  const key = process.env.HELIUS_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ jsonrpc: "2.0", id: "raventracer", method, params }),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { result?: T }).result ?? null;
  } catch {
    return null;
  }
}

type RugSummary = { score_normalised?: number; risks?: { name: string; description?: string; level?: string }[] };

async function rugcheck(mint: string): Promise<RugSummary | null> {
  try {
    const res = await fetch(`https://api.rugcheck.xyz/v1/tokens/${mint}/report/summary`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as RugSummary;
  } catch {
    return null;
  }
}

type CgInfo = {
  data?: {
    attributes: {
      gt_score?: number | null;
      gt_verified?: boolean;
      is_honeypot?: boolean | "unknown" | null;
      categories?: string[];
      image_url?: string | null;
      holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null } | null } | null;
    };
  };
};

/** CoinGecko's onchain token info for one mint, when a CoinGecko key is set. */
async function coingeckoInfo(mint: string): Promise<TokenRisk["coingecko"] | null> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return null;
  const demo = process.env.COINGECKO_PLAN?.trim().toLowerCase() === "demo";
  const base = demo ? "https://api.coingecko.com/api/v3" : "https://pro-api.coingecko.com/api/v3";
  try {
    const res = await fetch(`${base}/onchain/networks/solana/tokens/${mint}/info`, {
      headers: { [demo ? "x-cg-demo-api-key" : "x-cg-pro-api-key"]: key, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const a = ((await res.json()) as CgInfo).data?.attributes;
    if (!a) return null;
    const top10 = Number(a.holders?.distribution_percentage?.top_10);
    return {
      gtScore: typeof a.gt_score === "number" ? a.gt_score : null,
      verified: a.gt_verified === true,
      honeypot: a.is_honeypot ?? null,
      holders: a.holders?.count ?? null,
      top10Pct: Number.isFinite(top10) ? top10 : null,
      categories: a.categories ?? [],
      imageUrl: a.image_url && !a.image_url.includes("missing") ? a.image_url : null,
    };
  } catch {
    return null;
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    }),
  );
  return out;
}

/**
 * Checks each mint. Well-known mints (USDC, USDT, wSOL) are skipped: their issuers keep authorities on purpose.
 * `rugcheckFirst` lists the mints that matter most (what the victim lost); they get RugCheck calls first.
 */
export async function checkTokens(mints: string[], rugcheckFirst: string[] = []): Promise<Record<string, TokenRisk>> {
  const out: Record<string, TokenRisk> = {};
  const todo: string[] = [];
  for (const m of [...new Set(mints)]) {
    if (knownSymbol(m)) continue;
    const hit = await cacheGet<TokenRisk>(`tokenrisk:v3:${m}`, DAY);
    if (hit) out[m] = hit;
    else todo.push(m);
  }
  if (!todo.length) return out;

  const accounts: ParsedMint[] = [];
  for (let i = 0; i < todo.length; i += 100) {
    const r = await rpc<{ value: ParsedMint[] }>("getMultipleAccounts", [todo.slice(i, i + 100), { encoding: "jsonParsed" }]);
    accounts.push(...(r?.value ?? todo.slice(i, i + 100).map(() => null)));
  }

  // Names and symbols from Helius DAS (one call per 1,000 mints), so the page doesn't show bare addresses.
  const names = new Map<string, { symbol?: string; name?: string }>();
  for (let i = 0; i < todo.length; i += 1000) {
    const assets = await rpc<({ id: string; content?: { metadata?: { symbol?: string; name?: string } } } | null)[]>(
      "getAssetBatch",
      { ids: todo.slice(i, i + 1000) },
    );
    for (const a of assets ?? []) {
      if (a) names.set(a.id, { symbol: a.content?.metadata?.symbol?.trim() || undefined, name: a.content?.metadata?.name?.trim() || undefined });
    }
  }

  const order = [...todo].sort((a, b) => Number(rugcheckFirst.includes(b)) - Number(rugcheckFirst.includes(a)));
  const rugTargets = new Set(order.slice(0, RUGCHECK_MAX));
  const rug = new Map<string, RugSummary | null>();
  const cgInfo = new Map<string, TokenRisk["coingecko"] | null>();
  await Promise.all([
    mapLimit([...rugTargets], 2, async (m) => rug.set(m, await rugcheck(m))),
    mapLimit([...rugTargets], 3, async (m) => cgInfo.set(m, await coingeckoInfo(m))),
  ]);

  const writes: Promise<void>[] = [];
  todo.forEach((mint, i) => {
    const info = accounts[i]?.data?.parsed?.type === "mint" ? accounts[i]!.data!.parsed!.info! : null;
    const flags: string[] = [];
    let mintAuthority: string | null | undefined;
    let freezeAuthority: string | null | undefined;
    const extensions: string[] = [];
    if (info) {
      mintAuthority = info.mintAuthority ?? null;
      freezeAuthority = info.freezeAuthority ?? null;
      if (mintAuthority) flags.push("The creator can still mint more of this token");
      if (freezeAuthority) flags.push("The creator can freeze holders' tokens");
      for (const e of info.extensions ?? []) {
        extensions.push(e.extension);
        if (RISKY_EXTENSIONS[e.extension]) flags.push(RISKY_EXTENSIONS[e.extension]);
      }
    }
    const r = rug.get(mint);
    const rugRisks = (r?.risks ?? []).map((x) => ({ name: x.name, level: x.level ?? "", description: x.description }));
    for (const x of rugRisks) {
      // Authority risks are already read from the chain above; don't say them twice.
      if (info && ONCHAIN_DUPES.test(x.name)) continue;
      if (x.level === "danger") flags.push(`RugCheck: ${x.name}`);
    }

    const cgi = cgInfo.get(mint) ?? undefined;
    if (cgi) {
      if (cgi.honeypot === true) flags.push("CoinGecko: flagged as a honeypot (you may be able to buy but not sell)");
      if (cgi.gtScore != null && cgi.gtScore < 30) flags.push(`CoinGecko: low trust score (${Math.round(cgi.gtScore)} out of 100)`);
      // Custodied assets (tokenized stocks) are concentrated by design, so only flag unverified tokens.
      if (!cgi.verified && cgi.top10Pct != null && cgi.top10Pct >= 80)
        flags.push(`CoinGecko: the 10 biggest holders own ${Math.round(cgi.top10Pct)}% of the supply`);
    }

    const risk: TokenRisk = {
      mint,
      symbol: names.get(mint)?.symbol,
      name: names.get(mint)?.name,
      checked: Boolean(info),
      mintAuthority,
      freezeAuthority,
      extensions,
      rugcheck: r ? { score: r.score_normalised ?? null, risks: rugRisks } : undefined,
      coingecko: cgi,
      flags,
    };
    out[mint] = risk;
    // Only cache complete answers, so a failed call is retried next time.
    if (info && (!rugTargets.has(mint) || r)) writes.push(cacheSet(`tokenrisk:v3:${mint}`, risk));
  });
  await Promise.all(writes);
  return out;
}
