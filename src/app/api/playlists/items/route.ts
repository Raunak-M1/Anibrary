import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

const Body = z.object({
  animeId: z.string().uuid(),
  playlistId: z.string().uuid().optional(),
  watchLater: z.boolean().optional(),
  action: z.enum(["add", "remove"]),
});

/** Adds or removes one anime. `watchLater: true` targets the default list, creating it on first use. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    let playlistId = body.playlistId ?? null;

    if (body.watchLater) {
      const { data, error } = await sb.rpc("ensure_watch_later");
      if (error || !data) return json({ error: "save_failed", message: "Couldn\u2019t open your Watch later list." }, 500);
      playlistId = data as string;
    }
    if (!playlistId) return json({ error: "bad_request", message: "Choose a playlist." }, 400);

    // RLS already restricts writes, but checking ownership first gives a clear 404 instead of a silent no-op.
    const { data: owned } = await sb.from("playlists").select("id").eq("id", playlistId).eq("user_id", userId).maybeSingle();
    if (!owned) return json({ error: "not_found", message: "That playlist no longer exists." }, 404);

    if (body.action === "remove") {
      const { error } = await sb.from("playlist_items").delete().eq("playlist_id", playlistId).eq("anime_id", body.animeId);
      if (error) return json({ error: "save_failed", message: "Couldn\u2019t remove it." }, 500);
      return json({ ok: true, playlistId });
    }

    const { count } = await sb.from("playlist_items").select("anime_id", { count: "exact", head: true }).eq("playlist_id", playlistId);
    const { error } = await sb
      .from("playlist_items")
      .upsert({ playlist_id: playlistId, anime_id: body.animeId, position: count ?? 0 }, { onConflict: "playlist_id,anime_id", ignoreDuplicates: true });
    if (error) {
      return json({ error: "save_failed", message: error.code === "23503" ? "That anime no longer exists." : "Couldn\u2019t save it." }, error.code === "23503" ? 404 : 500);
    }
    return json({ ok: true, playlistId });
  });
}
