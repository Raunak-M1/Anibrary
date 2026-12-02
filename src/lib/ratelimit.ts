/**
 * Best-effort in-memory sliding-window limiter. It protects a single server instance only; serverless
 * deployments run many instances, so treat it as a cheap first layer and ALSO configure Supabase Auth's own
 * limits and an edge/WAF rate limit (see README). Security-critical limits (Owner login) are database-backed.
 */
export interface LimitResult { ok: boolean; remaining: number; retryAfterMs: number }

export function createLimiter(opts: { windowMs: number; max: number; maxKeys?: number }) {
  const hits = new Map<string, number[]>();
  const maxKeys = opts.maxKeys ?? 5000;
  return {
    hit(key: string, now: number = Date.now()): LimitResult {
      const cutoff = now - opts.windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > cutoff);
      if (recent.length >= opts.max) {
        hits.set(key, recent);
        return { ok: false, remaining: 0, retryAfterMs: Math.max(recent[0]! + opts.windowMs - now, 0) };
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > maxKeys) {
        for (const [k, v] of hits) { if (!v.some((t) => t > cutoff)) hits.delete(k); if (hits.size <= maxKeys * 0.8) break; }
        if (hits.size > maxKeys) hits.delete(hits.keys().next().value as string); // hard bound
      }
      return { ok: true, remaining: opts.max - recent.length, retryAfterMs: 0 };
    },
    reset(key: string) { hits.delete(key); },
  };
}
