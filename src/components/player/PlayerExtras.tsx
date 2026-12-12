import { Heart } from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { RelatedGrid } from "@/components/detail/RelatedGrid";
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
  const cards = related.recommended.slice(0, 12);
  return (
    <div className="mx-auto grid max-w-[1500px] gap-10 px-4 pb-14 pt-2 sm:px-6">
      <div className="lg:max-w-[calc(100%-23rem)]">
        <EpisodeComments episodeId={episodeId} comments={comments} viewerId={me?.profile ? me.user.id : null} signedIn={!!me?.profile} next={path} />
      </div>
      {related.related.length > 0 && (
        <div className="panel p-5 sm:p-7 lg:max-w-[calc(100%-23rem)]"><RelatedGrid items={related.related} /></div>
      )}
      {cards.length > 0 && (
        <section aria-labelledby="more">
          <p className="eyebrow flex items-center gap-2"><Heart size={16} aria-hidden /> Picked for you</p>
          <h2 id="more" className="display mt-2 mb-5 text-4xl sm:text-5xl">More like this</h2>
          <div className="rail">{cards.map((a) => <AnimeCard key={a.id} anime={a} />)}</div>
        </section>
      )}
    </div>
  );
}
