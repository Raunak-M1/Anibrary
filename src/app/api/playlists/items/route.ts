import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

const Body = z.object({
  animeId: z.string().uuid(),
  playlistId: z.string().uuid().optional(),
  watchLater: z.boolean().optional(),
  action: z.enum(["add", "remove", "up", "down"]),
});

/** Adds, removes or reorders one anime. `watchLater: true` targets the default list, creating it on first use. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    let playlistId = body.playlistId ?? null;

    if (body.watchLater) {
      const { data, error } = await sb.rpc("ensure_watch_later");
      if (error || !data) return json({ error: "save_failed", message: "Couldn\u2019t open your Watch later list." }, 500);
      playlistId = data as string;
    }
    if (!playlistId) return json({ error: "bad_request", message: "Choose a playlist." }, 400);

    // RLS already restricts writes; checking ownership first gives a clear 404 instead of a silent no-op.
    const { data: owned } = await sb.from("playlists").select("id").eq("id", playlistId).eq("user_id", userId).maybeSingle();
    if (!owned) return json({ error: "not_found", message: "That playlist no longer exists." }, 404);

    if (body.action === "remove") {
      const { error } = await sb.from("playlist_items").delete().eq("playlist_id", playlistId).eq("anime_id", body.animeId);
      if (error) return json({ error: "save_failed", message: "Couldn\u2019t remove it." }, 500);
      return json({ ok: true, playlistId });
    }

    if (body.action === "up" || body.action === "down") {
      const { data: rows } = await sb
        .from("playlist_items")
        .select("anime_id,position,added_at")
        .eq("playlist_id", playlistId)
        .order("position")
        .order("added_at");
      const list = (rows ?? []) as { anime_id: string }[];
      const i = list.findIndex((r) => r.anime_id === body.animeId);
      const j = body.action === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return json({ ok: true, playlistId });
      const a = list[i]!;
      const b = list[j]!;
      await sb.from("playlist_items").update({ position: j }).eq("playlist_id", playlistId).eq("anime_id", a.anime_id);
      await sb.from("playlist_items").update({ position: i }).eq("playlist_id", playlistId).eq("anime_id", b.anime_id);
      return json({ ok: true, playlistId });
    }

    const { count } = await sb.from("playlist_items").select("anime_id", { count: "exact", head: true }).eq("playlist_id", playlistId);
    const { error } = await sb
      .from("playlist_items")
      .upsert({ playlist_id: playlistId, anime_id: body.animeId, position: count ?? 0 }, { onConflict: "playlist_id,anime_id", ignoreDuplicates: true });
    if (error) {
      const missing = error.code === "23503";
      return json({ error: "save_failed", message: missing ? "That anime no longer exists." : "Couldn\u2019t save it." }, missing ? 404 : 500);
    }
    return json({ ok: true, playlistId });
  });
}
