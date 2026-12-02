import { json } from "@/lib/http";
import { requireOwnerApi } from "@/lib/owner/runtime";
import { safeTerm } from "@/lib/search-params";
import { supabaseConfigured } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
interface Opt { value: string; label: string }

/**
 * Owner-only menus for the admin pickers (Anime → Season → Episode → Source, plus servers and languages).
 * GET /api/admin/options?kind=anime&q=… | kind=season&parent=<animeId> | kind=episode&parent=<seasonId> | kind=source&parent=<episodeId>
 * | kind=server | kind=language.  Add &id=<id> to resolve one option's label (used when editing a saved value).
 * Read-only; ids are validated before they reach a query.
 */
export async function GET(req: Request) {
  try { await requireOwnerApi(); } catch { return json({ error: "unauthorized" }, 401); }
  if (!supabaseConfigured()) return json({ error: "setup_required" }, 503);
  const u = new URL(req.url);
  const kind = u.searchParams.get("kind") ?? "";
  const parent = u.searchParams.get("parent") ?? "";
  const id = u.searchParams.get("id") ?? "";
  const q = safeTerm(u.searchParams.get("q") ?? "");
  if ((parent && !UUID.test(parent)) || (id && !UUID.test(id) && !/^\d{1,9}$/.test(id))) return json({ error: "invalid_request" }, 400);
  const db = createAdminClient();
  let opts: Opt[] = [];
  switch (kind) {
    case "anime": {
      let qb = db.from("anime").select("id,title,release_year").order("title").limit(30);
      if (id) qb = qb.eq("id", id); else if (q) qb = qb.or(`title.ilike.%${q}%,title_english.ilike.%${q}%`);
      opts = ((await qb).data ?? []).map((r) => ({ value: r.id as string, label: `${r.title as string}${r.release_year ? ` (${r.release_year as number})` : ""}` }));
      break;
    }
    case "season": {
      let qb = db.from("seasons").select("id,number,title,anime(title)").order("number").limit(60);
      if (id) qb = qb.eq("id", id); else if (parent) qb = qb.eq("anime_id", parent); else return json({ options: [] });
      opts = ((await qb).data ?? []).map((r) => ({ value: r.id as string, label: `${(r.anime as unknown as { title: string } | null)?.title ?? "Anime"} · ${r.title ?? `Season ${r.number}`}` }));
      break;
    }
    case "episode": {
      let qb = db.from("episodes").select("id,number,title,is_published,seasons(number,anime(title))").order("number").limit(500);
      if (id) qb = qb.eq("id", id); else if (parent) qb = qb.eq("season_id", parent); else return json({ options: [] });
      opts = ((await qb).data ?? []).map((r) => { const s = r.seasons as unknown as { number: number; anime: { title: string } | null } | null; return { value: r.id as string, label: `${s?.anime?.title ?? "Anime"} · S${s?.number ?? "?"} · Ep ${Number(r.number)}${r.title ? ` — ${r.title as string}` : ""}${r.is_published ? "" : " (unpublished)"}` }; });
      break;
    }
    case "source": {
      let qb = db.from("video_sources").select("id,provider_type,display_label,enabled,video_servers(label)").order("priority").limit(100);
      if (id) qb = qb.eq("id", id); else if (parent) qb = qb.eq("episode_id", parent); else return json({ options: [] });
      opts = ((await qb).data ?? []).map((r) => ({ value: r.id as string, label: `${(r.video_servers as unknown as { label: string } | null)?.label ?? "Server"} · ${r.display_label ?? r.provider_type}${r.enabled ? "" : " (disabled)"}` }));
      break;
    }
    case "server": {
      let qb = db.from("video_servers").select("id,label,name").order("sort_order");
      if (id) qb = qb.eq("id", id);
      opts = ((await qb).data ?? []).map((r) => ({ value: r.id as string, label: `${r.label as string}${r.name ? ` — ${r.name as string}` : ""}` }));
      break;
    }
    case "language": {
      let qb = db.from("languages").select("id,code,label").order("sort_order");
      if (id) qb = qb.eq("id", Number(id));
      opts = ((await qb).data ?? []).map((r) => ({ value: String(r.id), label: `${r.label as string} (${r.code as string})` }));
      break;
    }
    default: return json({ error: "invalid_request" }, 400);
  }
  return json({ options: opts });
}
