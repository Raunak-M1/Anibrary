import Link from "next/link";
import { LogIn, Sparkles } from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { Hero } from "@/components/anime/Hero";
import { SectionHeader } from "@/components/home/SectionHeader";
import { getMe } from "@/lib/auth/session";
import { getFeatured, getHomeSections } from "@/lib/catalog";
import { createUserClient } from "@/lib/supabase/server";

interface CwRow { episode_id: string; position_seconds: number; duration_seconds: number | null; episodes: { number: number; title: string | null; seasons: { anime: { slug: string; title: string } | null } | null } | null }

async function continueWatching(): Promise<CwRow[] | null> {
  try {
    const me = await getMe();
    if (!me?.profile) return null;
    const sb = await createUserClient();
    const { data } = await sb.from("watch_progress").select("episode_id,position_seconds,duration_seconds,episodes(number,title,seasons(anime(slug,title)))")
      .eq("user_id", me.user.id).eq("completed", false).gt("position_seconds", 10).order("updated_at", { ascending: false }).limit(8);
    return ((data ?? []) as unknown as CwRow[]).filter((r) => r.episodes?.seasons?.anime);
  } catch { return null; }
}

/** "View all" target for a section: the search page with the same filters the section uses. */
const VIEW_ALL: Record<string, string> = {
  trending: "/search", popular: "/search?sort=rating", new_on_site: "/search?sort=newest", recently_added: "/search?sort=newest",
  latest_episodes: "/search?sort=newest", upcoming: "/search?status=NOT_YET_RELEASED", popular_movies: "/search?format=MOVIE",
  seasonal: "/search?status=RELEASING", recommended: "/search?sort=rating",
};

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const [{ sections, source }, featured, cw] = await Promise.all([getHomeSections(), getFeatured(), continueWatching()]);
  const notice = sp.welcome === "1" ? "Welcome to ANIBRARY — your account is ready." : sp.reset === "1" ? "Your password was updated." : null;

  return (
    <>
      {notice && <div role="status" className="border-b border-lime-400/30 bg-lime-400/10 px-4 py-2 text-center text-sm text-lime-300">{notice}</div>}
      {source === "demo" && (
        <div role="status" className="border-b border-lime-400/30 bg-lime-400/10 px-4 py-2 text-center text-sm text-lime-300">
          Demo mode: showing invented placeholder titles. Configure Supabase to load the real catalogue.
        </div>
      )}
      {source === "none" && (
        <div role="alert" className="mx-auto mt-8 max-w-2xl rounded-xl border border-line bg-ink-850 p-6 text-center">
          <h1 className="text-xl font-bold">ANIBRARY isn’t set up yet</h1>
          <p className="mt-2 text-sm text-muted">The catalogue database is not configured. Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase values, and apply the migrations.</p>
        </div>
      )}

      <Hero slides={featured} />

      <div className="mx-auto max-w-[1500px] space-y-14 px-4 py-12 sm:px-6">
        {/* Continue Watching: guests get a useful replacement, never an empty area. */}
        <section aria-labelledby="cw" className="rise">
          <SectionHeader id="cw" sectionKey="continue_watching" title="Continue Watching" />
          {cw === null ? (
            <div className="panel relative flex flex-col items-start gap-4 overflow-hidden p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-lime-400/10 blur-3xl" aria-hidden />
              <div className="relative flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lime-400/10 text-lime-400"><Sparkles size={20} aria-hidden /></span>
                <p className="max-w-xl text-sm leading-relaxed text-muted">Pick up where you left off on any device. Browse freely as a guest; sign in only if you want your progress and library saved.</p>
              </div>
              <Link href="/login" className="relative inline-flex shrink-0 items-center gap-2 rounded-xl bg-lime-400 px-4 py-2.5 text-sm font-bold text-on-accent transition hover:bg-lime-300">
                <LogIn size={16} aria-hidden /> Sign in
              </Link>
            </div>
          ) : cw.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">Nothing in progress. Start an episode and it will appear here.</p>
          ) : (
            <ul className="rail">
              {cw.map((r) => {
                const pct = r.duration_seconds ? Math.min(100, Math.round((r.position_seconds / r.duration_seconds) * 100)) : 0;
                return (
                  <li key={r.episode_id} className="w-72">
                    <Link href={`/watch/${r.episode_id}`} className="panel group block p-4 transition hover:border-lime-400/60">
                      <p className="eyebrow !text-[10px]">Episode {r.episodes!.number}</p>
                      <p className="mt-1 line-clamp-1 font-bold group-hover:text-lime-300">{r.episodes!.seasons!.anime!.title}</p>
                      <p className="line-clamp-1 text-xs text-muted">{r.episodes!.title ?? "Continue watching"}</p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% watched`}><div className="h-full rounded-full bg-gradient-to-r from-lime-500 to-lime-300" style={{ width: `${pct}%` }} /></div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {sections.map((s) => (
          <section key={s.key} aria-labelledby={`sec-${s.key}`}>
            <SectionHeader id={`sec-${s.key}`} sectionKey={s.key} title={s.title} viewAll={s.key !== "genres" && s.items.length > 0 ? VIEW_ALL[s.key] : undefined} />
            {s.key === "genres" ? (
              s.genres && s.genres.length > 0
                ? <ul className="flex flex-wrap gap-2.5">{s.genres.map((g) => <li key={g}><Link href={`/search?genre=${encodeURIComponent(g)}`} className="inline-block rounded-full border border-line bg-ink-850/80 px-4 py-2 text-sm font-semibold transition hover:border-lime-400/60 hover:bg-lime-400/10 hover:text-lime-300">{g}</Link></li>)}</ul>
                : <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">No genres yet.</p>
            ) : s.error ? (
              <p role="alert" className="panel p-5 text-sm text-muted">{s.error}</p>
            ) : s.items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted">Nothing here yet.</p>
            ) : (
              <div className="rail">{s.items.map((a, idx) => <AnimeCard key={a.id} anime={a} rank={s.key === "trending" ? idx + 1 : undefined} priority={idx < 4 && s.key === sections[0]?.key} />)}</div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
