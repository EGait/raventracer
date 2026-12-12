import type { BridgeHandoff, BridgeName } from "../trace/types.ts";
import { resolveCctp } from "./cctp.ts";
import { resolveDebridge } from "./debridge.ts";
import type { BridgeExit } from "./detect.ts";
import { resolveLifi } from "./lifi.ts";
import { resolveMayan } from "./mayan.ts";
import type { Resolution, Resolver } from "./types.ts";
import { resolveWormhole } from "./wormhole.ts";

export type { BridgeExit } from "./detect.ts";

/** Allbridge has no public status API, so it (and anything unknown) goes straight to LI.FI. */
const RESOLVERS: Partial<Record<BridgeName, Resolver>> = {
  wormhole: resolveWormhole,
  debridge: resolveDebridge,
  mayan: resolveMayan,
  cctp: resolveCctp,
};

/** Optional cache (lib/cache.ts in the app; none in the check script). */
export type BridgeCache = {
  get<T>(key: string, ttlSeconds: number): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
};

const FINAL_TTL_S = 7 * 86_400;
const OPEN_TTL_S = 60;
const isFinal = (s: Resolution["status"]) => s === "confirmed" || s === "refunded";

/**
 * Where the funds of one bridge exit landed: the API of each bridge the transaction calls (most specific
 * first; Allbridge's CCTP route is answered by Circle, for example), then LI.FI.
 * Never throws; anything that fails or runs past `deadline` comes back "unresolved".
 * Results are cached 7 days once final (confirmed/refunded), 60 seconds otherwise.
 */
export async function resolveHandoff(exit: BridgeExit, deadline: number, cache?: BridgeCache): Promise<BridgeHandoff> {
  const base = {
    bridge: exit.bridge,
    srcSignature: exit.srcSignature,
    mint: exit.mint,
    amount: exit.amount,
    timestamp: exit.timestamp,
  };
  const key = `bridge:v1:${exit.srcSignature}`;
  try {
    const hit = await cache?.get<{ at: number; r: Resolution }>(key, FINAL_TTL_S);
    if (hit && (isFinal(hit.r.status) || Date.now() - hit.at < OPEN_TTL_S * 1000)) return { ...base, ...hit.r };
  } catch {
    // A cache miss is fine.
  }

  let found: Resolution | null = null;
  for (const resolve of [...exit.via.map((b) => RESOLVERS[b]), resolveLifi]) {
    if (!resolve || Date.now() >= deadline) continue;
    try {
      found = await resolve(exit.srcSignature, deadline);
    } catch {
      found = null;
    }
    if (found) break;
  }
  const result: Resolution = found ?? { status: "unresolved" };
  try {
    await cache?.set(key, { at: Date.now(), r: result });
  } catch {
    // Not caching is fine.
  }
  return { ...base, ...result };
}
