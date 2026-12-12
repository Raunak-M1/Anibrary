import Link from "next/link";
import { ArrowUpRight, CalendarClock, Clapperboard, Flame, Heart, History, type LucideIcon, Sparkles, Star, Sun, Tags, TrendingUp, Zap } from "lucide-react";

/** Eyebrow, icon and one-line subtitle for each homepage section key. Unknown keys get a neutral default. */
export const SECTION_COPY: Record<string, { eyebrow: string; sub: string; icon: LucideIcon }> = {
  continue_watching: { eyebrow: "Pick up again", sub: "Right where you left off.", icon: History },
  latest_episodes: { eyebrow: "Fresh drops", sub: "The newest episodes, just added.", icon: Zap },
  trending: { eyebrow: "On the radar", sub: "The anime everyone’s watching right now.", icon: TrendingUp },
  popular: { eyebrow: "Fan favorites", sub: "The series that earned a spot in everyone’s library.", icon: Flame },
  new_on_site: { eyebrow: "Just landed", sub: "Brand-new to the library.", icon: Sparkles },
  recently_added: { eyebrow: "Recently added", sub: "Catch up on what’s new here.", icon: Sparkles },
  upcoming: { eyebrow: "Coming soon", sub: "Mark your calendar for these.", icon: CalendarClock },
  recommended: { eyebrow: "Picked for you", sub: "Highly rated titles worth your evening.", icon: Heart },
  popular_movies: { eyebrow: "The big screen", sub: "Feature-length stories worth making time for.", icon: Clapperboard },
  seasonal: { eyebrow: "This season", sub: "Airing now, new episodes every week.", icon: Sun },
  genres: { eyebrow: "Find your vibe", sub: "Jump straight into a genre.", icon: Tags },
};
const FALLBACK = { eyebrow: "Explore", sub: "", icon: Star };

export function SectionHeader({ id, sectionKey, title, viewAll }: { id: string; sectionKey: string; title: string; viewAll?: string }) {
  const c = SECTION_COPY[sectionKey] ?? FALLBACK;
  const Icon = c.icon;
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="eyebrow flex items-center gap-2"><Icon size={16} aria-hidden /> {c.eyebrow}</p>
        <h2 id={id} className="display mt-2 text-4xl sm:text-5xl">{title}</h2>
        {c.sub && <p className="mt-2 text-sm text-muted sm:text-base">{c.sub}</p>}
      </div>
      {viewAll && (
        <Link href={viewAll} className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-sm font-semibold text-fg/90 transition hover:border-lime-400/60 hover:text-lime-300">
          View all <ArrowUpRight size={16} className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
    </div>
  );
}
