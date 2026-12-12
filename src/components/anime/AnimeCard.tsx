import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import type { AnimeCardData } from "@/lib/catalog";
import { CardWatchlistButton } from "./CardWatchlistButton";

const STATUS_LABEL: Record<string, string> = {
  RELEASING: "Airing", FINISHED: "Completed", NOT_YET_RELEASED: "Upcoming", CANCELLED: "Cancelled", HIATUS: "Hiatus",
};

/** Deterministic generated artwork for entries with no poster, so nothing looks broken and nothing is borrowed. */
export function placeholderGradient(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `linear-gradient(160deg, hsl(${h} 35% 16%), hsl(${(h + 60) % 360} 30% 8%))`;
}

/** Poster card. `rank` shows a #01-style badge (used by the Trending rail). */
export function AnimeCard({ anime, priority = false, rank }: { anime: AnimeCardData; priority?: boolean; rank?: number }) {
  const real = /^[0-9a-f]{8}-/i.test(anime.id); // demo entries have no database row to save
  return (
    <div className="anime-card relative w-40 sm:w-48">
    <Link href={`/anime/${anime.slug}`} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-[var(--radius-card)] border border-line bg-ink-800 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.7)] transition duration-300 group-hover:-translate-y-1 group-hover:border-lime-400/60 group-hover:shadow-[0_18px_40px_-14px_rgb(182_255_59/0.25)]">
        {anime.posterUrl ? (
          <Image src={anime.posterUrl} alt="" fill sizes="(min-width:640px) 192px, 160px" className="object-cover transition duration-500 group-hover:scale-[1.04]" priority={priority} />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center p-3" style={{ background: placeholderGradient(anime.slug) }} aria-hidden>
            <span className="text-xs font-semibold uppercase tracking-widest text-muted/80">No artwork</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink-950/85 to-transparent" aria-hidden />
        <div className="absolute left-2 top-2 flex gap-1.5">
          {rank != null ? (
            <span className="display rounded-md bg-lime-400 px-2 py-0.5 text-base text-on-accent shadow">#{String(rank).padStart(2, "0")}</span>
          ) : (
            <span className="rounded-md bg-ink-950/75 px-1.5 py-0.5 text-[11px] font-semibold text-lime-400 backdrop-blur">{STATUS_LABEL[anime.status] ?? anime.status}</span>
          )}
          {anime.isDemo && <span className="rounded-md bg-lime-400 px-1.5 py-0.5 text-[11px] font-bold text-on-accent">DEMO</span>}
        </div>
        {anime.rating != null && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-ink-950/80 px-2 py-0.5 text-xs font-bold backdrop-blur">
            <Star size={12} className="fill-lime-400 text-lime-400" aria-hidden /> {anime.rating.toFixed(1)}
          </span>
        )}
      </div>
      <h3 className="mt-2.5 line-clamp-1 text-[15px] font-bold leading-snug transition group-hover:text-lime-400">{anime.title}</h3>
      <p className="card-meta mt-0.5 text-xs uppercase tracking-wide text-muted">
        {[anime.format.replace("_", " "), anime.year, anime.episodeCount != null ? `${anime.episodeCount} ep` : null].filter(Boolean).join("  •  ")}
      </p>
    </Link>
    {real && <CardWatchlistButton animeId={anime.id} title={anime.title} />}
    </div>
  );
}

export function CardSkeletonRow({ n = 8 }: { n?: number }) {
  return (
    <div className="rail" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => <div key={i} className="skeleton aspect-[2/3] w-40 sm:w-48" />)}
    </div>
  );
}
