import { isAuthorizedCron } from "@/lib/cron-auth";
import { supabaseConfigured } from "@/lib/config";
import { json } from "@/lib/http";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 48 * 3600_000; // never announce episodes that aired long ago (e.g. after the cron was down)

/**
 * Delivers schedule reminders. Call it every 5–15 minutes with `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron, a GitHub Actions schedule or Supabase pg_cron). Each reminder fires once: rows are claimed
 * by setting notified_at first, so two overlapping runs cannot notify twice.
 */
async function run(req: Request) {
  if (!isAuthorizedCron(req.headers.get("authorization"), process.env.CRON_SECRET)) return json({ error: "unauthorized" }, 401);
  if (!supabaseConfigured()) return json({ error: "setup_required" }, 503);
  const db = createAdminClient();
  const now = Date.now();
  const { data: due, error } = await db.from("airing_schedule").select("id,episode_number,anime(slug,title)")
    .lte("airs_at", new Date(now).toISOString()).gte("airs_at", new Date(now - WINDOW_MS).toISOString()).limit(200);
  if (error) return json({ error: "query_failed" }, 500);
  const byId = new Map((due ?? []).map((r) => [r.id as string, r as unknown as { id: string; episode_number: number | string; anime: { slug: string; title: string } | null }]));
  if (byId.size === 0) return json({ ok: true, delivered: 0 });

  const { data: claimed, error: e2 } = await db.from("schedule_reminders").update({ notified_at: new Date(now).toISOString() })
    .in("schedule_id", [...byId.keys()]).is("notified_at", null).select("user_id,schedule_id");
  if (e2) return json({ error: "claim_failed" }, 500);

  let delivered = 0;
  for (const c of claimed ?? []) {
    const s = byId.get(c.schedule_id as string);
    if (!s?.anime) continue;
    await notify(c.user_id as string, { type: "reminder", title: `${s.anime.title} · episode ${Number(s.episode_number)} is out`, body: "An episode you set a reminder for has aired.", link: `/anime/${s.anime.slug}` });
    delivered++;
  }
  return json({ ok: true, delivered });
}
export const GET = run;
export const POST = run;
