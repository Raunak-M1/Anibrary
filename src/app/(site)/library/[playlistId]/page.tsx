import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlaylistItemControls, PlaylistMenu } from "@/components/account/PlaylistControls";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ playlistId: string }> };

interface ItemRow {
  anime_id: string; position: number; added_at: string;
  anime: { id: string; slug: string; title: string; poster_url: string | null; episode_count: number | null } | null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { playlistId } = await params;
  if (!supabaseConfigured()) return { title: "Playlist", robots: { index: false } };
  const sb = await createUserClient();
  const { data } = await sb.from("playlists").select("name,is_public").eq("id", playlistId).maybeSingle();
  return { title: (data?.name as string) ?? "Playlist", robots: { index: data?.is_public === true } };
}

export default async function PlaylistPage({ params }: Props) {
  const { playlistId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(playlistId)) notFound();
  if (!supabaseConfigured()) notFound();

  const sb = await createUserClient();
  // RLS returns nothing for a private list the viewer does not own, so this is also the access check.
  const { data: playlist } = await sb.from("playlists").select("id,user_id,name,is_public,kind").eq("id", playlistId).maybeSingle();
  if (!playlist) notFound();

  const me = await getMe().catch(() => null);
  const isOwner = me?.user.id === playlist.user_id;

  const { data } = await sb
    .from("playlist_items")
    .select("anime_id,position,added_at,anime(id,slug,title,poster_url,episode_count)")
    .eq("playlist_id", playlistId)
    .order("position")
    .order("added_at");

  const items = ((data ?? []) as unknown as ItemRow[]).filter((i) => i.anime);
  const label = playlist.kind === "watch_later" ? "Private" : playlist.is_public ? "Public" : "Private";

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6">
      <Link href="/library" className="text-sm text-muted hover:text-lime-400">← Library</Link>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold">{playlist.name as string}</h1>
          <p className="mt-1 text-sm text-muted">
            {isOwner ? null : <span className="mr-1">{label} ·</span>}
            {items.length} anime
          </p>
        </div>
        {isOwner && (
          <PlaylistMenu
            id={playlist.id as string}
            name={playlist.name as string}
            isPublic={playlist.is_public as boolean}
            canDelete={playlist.kind !== "watch_later"}
          />
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center">
          <p className="font-semibold">Nothing here yet</p>
          <p className="mt-1 text-sm text-muted">{isOwner ? "Use the + button on any anime to add it." : "This playlist is empty."}</p>
          {isOwner && <Link href="/search" className="mt-4 inline-block rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-[#0a0f02]">Browse anime</Link>}
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-3 gap-y-6">
          {items.map((it, i) => {
            const a = it.anime!;
            return (
              <li key={it.anime_id} className="min-w-0">
                <Link href={`/anime/${a.slug}`} className="group block">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-[var(--radius-card)] border border-line bg-ink-800 group-hover:border-lime-400/60">
                    {a.poster_url ? <Image src={a.poster_url} alt="" fill sizes="160px" className="object-cover" /> : <div className="absolute inset-0 grid place-items-end p-2 text-xs text-muted">No artwork</div>}
                  </div>
                  <h2 className="mt-2 line-clamp-2 text-sm font-medium group-hover:text-lime-400">{a.title}</h2>
                </Link>
                {a.episode_count != null && <p className="text-xs text-muted">{a.episode_count} episodes</p>}
                {isOwner && (
                  <PlaylistItemControls playlistId={playlistId} animeId={a.id} first={i === 0} last={i === items.length - 1} />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
