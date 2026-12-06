import { clientIp, json } from "@/lib/http";
import { createLimiter } from "@/lib/ratelimit";
import { createUserClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/config";

export const runtime = "nodejs";
const limiter = createLimiter({ windowMs: 60_000, max: 30 });

/** Find Users Profiles. Public fields only: no email, no age, no private setting. */
export async function GET(req: Request) {
  if (!supabaseConfigured()) return json({ results: [] });
  if (!limiter.hit(clientIp(req)).ok) {
    return json({ error: "rate_limited", message: "Too many searches. Try again in a minute." }, 429);
  }

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 30);
  if (q.length < 2) return json({ results: [] });

  const sb = await createUserClient();
  const { data, error } = await sb.rpc("search_profiles", { q, max_rows: 20 });
  if (error) return json({ error: "search_failed", message: "Search is unavailable right now." }, 503);

  return json({
    results: (data ?? []).map((r: Record<string, unknown>) => ({
      username: r.username as string,
      displayName: r.display_name as string,
      avatarUrl: (r.avatar_url as string | null) ?? null,
      followers: Number(r.followers ?? 0),
    })),
  });
}
