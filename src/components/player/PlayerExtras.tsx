import { AnimeCard } from "@/components/anime/AnimeCard";
import { EpisodeComments, type CommentView } from "./EpisodeComments";
import { getMe } from "@/lib/auth/session";
import { getRelatedForAnime } from "@/lib/catalog";
import { createUserClient } from "@/lib/supabase/server";

interface Row { id: string; body: string; created_at: string; author_id: string; profiles: { username: string; display_name: string | null } | null }

/** Comments and related anime under the player. Server component: nothing here can reveal hidden or deleted comments (RLS). */
export async function PlayerExtras({ episodeId, animeId, path }: { episodeId: string; animeId: string; path: string }) {
  const [me, related, comments] = await Promise.all([
    getMe().catch(() => null),
    getRelatedForAnime(animeId),
    (async () => {
      try {
        const sb = await createUserClient();
        const { data } = await sb.from("episode_comments").select("id,body,created_at,author_id,profiles(username,display_name)").eq("episode_id", episodeId).order("created_at", { ascending: false }).limit(100);
        return ((data ?? []) as unknown as Row[]).map((r): CommentView => ({ id: r.id, body: r.body, createdAt: r.created_at, authorId: r.author_id, username: r.profiles?.username ?? null, displayName: r.profiles?.display_name ?? null }));
      } catch { return [] as CommentView[]; }
    })(),
  ]);
  const cards = [...related.related.map((r) => r.anime), ...related.recommended].slice(0, 12);
  return (
    <div className="mx-auto max-w-[1500px] px-4 pb-10 sm:px-6">
      <div className="lg:max-w-[calc(100%-23rem)]">
        <EpisodeComments episodeId={episodeId} comments={comments} viewerId={me?.profile ? me.user.id : null} signedIn={!!me?.profile} next={path} />
      </div>
      {cards.length > 0 && (
        <section className="mt-10" aria-labelledby="more">
          <h2 id="more" className="mb-3 text-lg font-bold">More like this</h2>
          <div className="rail">{cards.map((a) => <AnimeCard key={a.id} anime={a} />)}</div>
        </section>
      )}
    </div>
  );
}
