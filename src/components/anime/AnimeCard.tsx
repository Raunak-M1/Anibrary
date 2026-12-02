import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import type { AnimeCardData } from "@/lib/catalog";
import { CardWatchlistButton } from "./CardWatchlistButton";

const STATUS_LABEL: Record<string, string> = {
  RELEASING: "Airing", FINISHED: "Completed", NOT_YET_RELEASED: "Upcoming", CANCELLED: "Cancelled", HIATUS: "Hiatus",
};

/** Deterministic generated artwork for entries with no poster, so nothing looks broken and nothing is borrowed. */
function placeholderGradient(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `linear-gradient(160deg, hsl(${h} 35% 16%), hsl(${(h + 60) % 360} 30% 8%))`;
}

export function AnimeCard({ anime, priority = false }: { anime: AnimeCardData; priority?: boolean }) {
  const real = /^[0-9a-f]{8}-/i.test(anime.id); // demo entries have no database row to save
  return (
    <div className="anime-card relative w-36 sm:w-44">
    <Link href={`/anime/${anime.slug}`} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-[var(--radius-card)] border border-line bg-ink-800 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-lime-400/60">
        {anime.posterUrl ? (
          <Image src={anime.posterUrl} alt="" fill sizes="(min-width:640px) 176px, 144px" className="object-cover" priority={priority} />
        ) : (
          <div className="absolute inset-0 flex items-end p-3" style={{ background: placeholderGradient(anime.slug) }} aria-hidden>
            <span className="text-xs font-semibold uppercase tracking-widest text-muted/80">No artwork</span>
          </div>
        )}
        <div className="absolute left-2 top-2 flex gap-1.5">
          <span className="rounded-md bg-ink-950/80 px-1.5 py-0.5 text-[11px] font-semibold text-lime-400 backdrop-blur">{STATUS_LABEL[anime.status] ?? anime.status}</span>
          {anime.isDemo && <span className="rounded-md bg-lime-400 px-1.5 py-0.5 text-[11px] font-bold text-on-accent">DEMO</span>}
        </div>
        {anime.rating != null && (
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-ink-950/80 px-1.5 py-0.5 text-xs font-semibold backdrop-blur">
            <Star size={12} className="fill-lime-400 text-lime-400" aria-hidden /> {anime.rating.toFixed(1)}
          </span>
        )}
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm font-medium leading-snug group-hover:text-lime-400">{anime.title}</h3>
      <p className="card-meta mt-0.5 text-xs text-muted">
        {[anime.format.replace("_", " "), anime.year, anime.episodeCount != null ? `${anime.episodeCount} ep` : null].filter(Boolean).join(" · ")}
      </p>
    </Link>
    {real && <CardWatchlistButton animeId={anime.id} title={anime.title} />}
    </div>
  );
}

export function CardSkeletonRow({ n = 8 }: { n?: number }) {
  return (
    <div className="rail" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => <div key={i} className="skeleton aspect-[2/3] w-36 sm:w-44" />)}
    </div>
  );
}
