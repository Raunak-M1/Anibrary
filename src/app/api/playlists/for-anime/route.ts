import { json } from "@/lib/http";
import { getMe } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** The signed-in member's playlists plus whether this anime is already in each one. */
export async function GET(req: Request) {
  const animeId = new URL(req.url).searchParams.get("animeId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(animeId)) return json({ error: "bad_request" }, 400);

  const me = await getMe().catch(() => null);
  if (!me?.profile) return json({ error: "unauthorised", message: "Please log in." }, 401);

  const sb = await createUserClient();
  const [{ data: lists }, { data: items }] = await Promise.all([
    sb.from("playlists").select("id,name,is_public,kind").eq("user_id", me.user.id).order("kind").order("created_at", { ascending: false }).limit(101),
    sb.from("playlist_items").select("playlist_id").eq("anime_id", animeId),
  ]);

  const inList = new Set((items ?? []).map((i) => i.playlist_id as string));
  return json({
    playlists: (lists ?? []).map((p) => ({
      id: p.id as string,
      name: p.name as string,
      isPublic: p.is_public as boolean,
      kind: p.kind as string,
      hasAnime: inList.has(p.id as string),
    })),
  });
}
