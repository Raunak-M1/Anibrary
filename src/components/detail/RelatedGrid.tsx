import Image from "next/image";
import Link from "next/link";
import { ChevronRight, MonitorPlay } from "lucide-react";
import type { AnimeCardData } from "@/lib/catalog";
import { placeholderGradient } from "@/components/anime/AnimeCard";

const RELATION: Record<string, string> = { SEQUEL: "Sequel", PREQUEL: "Prequel", SIDE_STORY: "Side story", SPIN_OFF: "Spin-off", ALTERNATIVE: "Alternative", RELATED: "Related" };

function Tile({ label, anime, current }: { label: string; anime: AnimeCardData; current?: boolean }) {
  return (
    <Link href={`/anime/${anime.slug}`} aria-current={current ? "page" : undefined}
      className={`dots group relative flex min-h-[6.5rem] flex-col items-center justify-center overflow-hidden rounded-xl border px-3 py-4 text-center transition ${current ? "glow-lime border-lime-400" : "border-line hover:border-lime-400/60"}`}>
      {anime.posterUrl
        ? <Image src={anime.posterUrl} alt="" fill sizes="(min-width:768px) 360px, 50vw" className="scale-125 object-cover opacity-55 blur-[2px] transition duration-500 group-hover:scale-[1.32] group-hover:opacity-70" />
        : <span className="absolute inset-0" style={{ background: placeholderGradient(anime.slug) }} aria-hidden />}
      <span className="absolute inset-0 bg-ink-950/55" aria-hidden />
      <span className="relative z-[1] line-clamp-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-lime-400">{label}</span>
      <span className="relative z-[1] mt-1 line-clamp-1 font-bold text-fg">{anime.title}</span>
      <span className="relative z-[1] mt-0.5 text-xs uppercase text-fg/70">{[anime.format.replace("_", " "), anime.year].filter(Boolean).join("  •  ")}</span>
    </Link>
  );
}

/** "Related seasons & series" — artwork tiles in a 2-column grid; the first `initial` are shown, the rest open on demand. */
export function RelatedGrid({ items, current, initial = 8, heading = true }: { items: { relation: string; anime: AnimeCardData }[]; current?: AnimeCardData; initial?: number; heading?: boolean }) {
  const all = current ? [{ relation: "THIS", anime: current }, ...items] : items;
  if (all.length === 0) return null;
  const label = (r: string) => (r === "THIS" ? "You’re here" : RELATION[r] ?? "Related");
  const first = all.slice(0, initial);
  const rest = all.slice(initial);
  return (
    <section aria-labelledby={heading ? "rel-grid" : undefined}>
      {heading && (
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="rel-grid" className="flex items-center gap-2.5 text-base font-extrabold uppercase tracking-[0.12em] sm:text-lg"><MonitorPlay size={22} className="text-lime-400" aria-hidden /> Related seasons &amp; series</h2>
          <span className="text-xs font-bold uppercase tracking-widest text-muted">{all.length} {all.length === 1 ? "entry" : "entries"}</span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {first.map((r) => <Tile key={r.anime.id} label={label(r.relation)} anime={r.anime} current={r.relation === "THIS"} />)}
      </div>
      {rest.length > 0 && (
        <details className="group/more mt-3">
          <summary className="flex cursor-pointer list-none items-center justify-center gap-1.5 rounded-xl border border-line py-3 text-sm font-bold text-fg/85 transition hover:border-lime-400/60 hover:text-lime-300 group-open/more:hidden [&::-webkit-details-marker]:hidden">
            View all {all.length} related <ChevronRight size={16} aria-hidden />
          </summary>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {rest.map((r) => <Tile key={r.anime.id} label={label(r.relation)} anime={r.anime} />)}
          </div>
        </details>
      )}
    </section>
  );
}
