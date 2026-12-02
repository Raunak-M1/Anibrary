import { supabaseConfigured } from "@/lib/config";
import { clientIp, json } from "@/lib/http";
import { suggestAvailable } from "@/lib/auth/session";
import { createLimiter } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { getVerifiedUser } from "@/lib/supabase/server";
import { USERNAME_RE } from "@/lib/validation";

export const runtime = "nodejs";
const limiter = createLimiter({ windowMs: 60_000, max: 30 });

/**
 * GET /api/username/check?u=name → { available, reason?, suggestions? }.
 * Returns only availability. It never returns, or accepts a lookup by, an email address.
 * This is advisory UX: the database unique index is what actually prevents duplicates (see signup route).
 */
export async function GET(req: Request) {
  if (!supabaseConfigured()) return json({ error: "setup_required" }, 503);
  if (!limiter.hit(clientIp(req)).ok) return json({ error: "rate_limited" }, 429);
  const u = new URL(req.url).searchParams.get("u")?.trim() ?? "";
  if (!USERNAME_RE.test(u)) return json({ available: false, reason: "invalid", message: "3–20 characters: letters, numbers or underscore." });

  const admin = createAdminClient();
  // A signed-in user re-checking their own current name is "available" to themselves.
  const user = await getVerifiedUser().catch(() => null);
  if (user) {
    const { data: mine } = await admin.from("profiles").select("username").eq("id", user.id).maybeSingle();
    if (mine && String(mine.username).toLowerCase() === u.toLowerCase()) return json({ available: true, own: true });
  }
  const { data, error } = await admin.rpc("username_available", { candidate: u });
  if (error) return json({ error: "server_error" }, 500);
  if (data) return json({ available: true });
  return json({ available: false, reason: "taken", message: "That username is taken.", suggestions: await suggestAvailable(u) });
}
