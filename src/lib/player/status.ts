import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { animeStatus } from "./selection";

/**
 * Recomputes the automatic status for the anime an episode belongs to.
 * There is no manual status: this is the only writer.
 * Failures are swallowed on purpose — a status refresh must never break playback.
 */
export async function syncAnimeStatus(sb: SupabaseClient, userId: string, episodeId: string): Promise<void> {
  try {
    const { data: ep } = await sb
      .from("episodes")
      .select("season_id, seasons(anime_id)")
      .eq("id", episodeId)
      .maybeSingle();

    const animeId = (ep as { seasons?: { anime_id?: string } | null } | null)?.seasons?.anime_id;
    if (!animeId) return;

    const { data: anime } = await sb.from("anime").select("status").eq("id", animeId).maybeSingle();
    if (!anime) return;

    const { data: seasons } = await sb.from("seasons").select("id").eq("anime_id", animeId);
    const seasonIds = (seasons ?? []).map((s) => s.id as string);
    if (seasonIds.length === 0) return;

    const { data: published } = await sb.from("episodes").select("id").in("season_id", seasonIds).eq("is_published", true);
    const publishedIds = (published ?? []).map((e) => e.id as string);
    if (publishedIds.length === 0) return;

    const { count: watchedCount } = await sb
      .from("watch_progress")
      .select("episode_id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("completed", true)
      .in("episode_id", publishedIds);

    const next = animeStatus(watchedCount ?? 0, publishedIds.length, String(anime.status ?? ""));
    if (!next) return;

    await sb.from("user_watchlists").upsert(
      { user_id: userId, anime_id: animeId, status: next },
      { onConflict: "user_id,anime_id" },
    );
  } catch {
    // ignored on purpose
  }
}
