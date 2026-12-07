import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import { TRACE_CONFIG } from "@/lib/trace/config";

/** Supabase is optional until it's configured; fall back to a per-instance memory cache. */
const memory = new Map<string, { at: number; value: unknown }>();

function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Reads `key` if it was written less than `ttlSeconds` ago (default: the trace cache TTL). */
export async function cacheGet<T>(key: string, ttlSeconds: number = TRACE_CONFIG.cacheTtlSeconds): Promise<T | null> {
  const ttlMs = ttlSeconds * 1000;
  if (!supabaseConfigured()) {
    const hit = memory.get(key);
    return hit && Date.now() - hit.at < ttlMs ? (hit.value as T) : null;
  }
  const { data, error } = await supabaseAdmin()
    .from("helius_cache")
    .select("response, fetched_at")
    .eq("key", key)
    .maybeSingle();
  if (error) {
    console.error("helius_cache read failed:", error.message);
    return null;
  }
  if (!data) return null;
  if (Date.now() - new Date(data.fetched_at).getTime() > ttlMs) return null;
  return data.response as T;
}

export async function cacheSet(key: string, value: unknown): Promise<void> {
  if (!supabaseConfigured()) {
    memory.set(key, { at: Date.now(), value });
    return;
  }
  const { error } = await supabaseAdmin()
    .from("helius_cache")
    .upsert({ key, response: value, fetched_at: new Date().toISOString() });
  if (error) console.error("helius_cache write failed:", error.message);
}
