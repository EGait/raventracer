/** Small JSON GET for the bridge APIs: paced per host, bounded by the caller's deadline, never throws. */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nextSlot = new Map<string, number>();

export type JsonResponse = { status: number; body: unknown };

/**
 * GET `url` as JSON. Requests to one host are spaced at least `minGapMs` apart.
 * Returns null when out of time, on a network error, or when the body isn't JSON.
 */
export async function getJson(
  url: string,
  deadline: number,
  opts: { minGapMs?: number; headers?: Record<string, string> } = {},
): Promise<JsonResponse | null> {
  const host = new URL(url).host;
  const now = Date.now();
  const slot = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, slot + (opts.minGapMs ?? 200));
  if (slot > now) {
    if (slot >= deadline) return null;
    await sleep(slot - now);
  }
  const remaining = deadline - Date.now();
  if (remaining <= 250) return null;
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: { accept: "application/json", ...opts.headers },
      signal: AbortSignal.timeout(Math.min(6_000, remaining)),
    });
    const text = await res.text();
    try {
      return { status: res.status, body: JSON.parse(text) };
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

/** Plain-object guard for parsing API responses defensively. */
export function obj(v: unknown): Record<string, unknown> | undefined {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

export function str(v: unknown): string | undefined {
  return typeof v === "string" && v ? v : undefined;
}

export function num(v: unknown): number | undefined {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
}
