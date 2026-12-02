import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { PlayerExtras } from "@/components/player/PlayerExtras";
import { WatchClient } from "@/components/player/WatchClient";
import { getEpisodePlayback } from "@/lib/player/data";

export const metadata: Metadata = { title: "Watch" };

type Props = { params: Promise<{ episodeId: string }>; searchParams: Promise<{ autoplay?: string }> };

export default async function WatchPage({ params, searchParams }: Props) {
  const { episodeId } = await params;
  const { autoplay } = await searchParams;
  const r = await getEpisodePlayback(episodeId);

  if (!r.ok) {
    if (r.reason === "not_found") notFound();
    const setup = r.reason === "not_configured";
    return (
      <div role="alert" className="mx-auto max-w-md px-4 py-20 text-center">
        <TriangleAlert className="mx-auto text-danger" aria-hidden />
        <h1 className="mt-3 text-lg font-bold">{setup ? "Playback needs the database" : "This episode couldn’t be loaded"}</h1>
        <p className="mt-2 text-sm text-muted">{setup ? "Configure Supabase (see README) to load episodes and sources." : "Something went wrong on our side."}</p>
        {!setup && <Link href={`/watch/${episodeId}`} className="mt-5 inline-block rounded-lg border border-line px-4 py-2 text-sm hover:border-lime-400/60">Retry</Link>}
      </div>
    );
  }
  // key = episode id → client state (selection, countdown, progress) resets cleanly on episode change.
  return (
    <>
      <WatchClient key={r.data.episode.id} data={r.data} autoPlay={autoplay === "1"} />
      <PlayerExtras episodeId={r.data.episode.id} animeId={r.data.anime.id} path={`/watch/${r.data.episode.id}`} />
    </>
  );
}
