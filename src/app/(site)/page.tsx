import Link from "next/link";
import { LogIn, Sparkles } from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { Hero } from "@/components/anime/Hero";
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

      <div className="mx-auto max-w-[1500px] space-y-10 px-4 py-10 sm:px-6">
        {/* Continue Watching: guests get a useful replacement, never an empty area. */}
        <section aria-labelledby="cw">
          <h2 id="cw" className="mb-3 text-xl font-bold">Continue Watching</h2>
          {cw === null ? (
          <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-gradient-to-br from-ink-850 to-ink-900 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 text-lime-400" size={20} aria-hidden />
                <p className="max-w-xl text-sm text-muted">Pick up where you left off on any device. Browse freely as a guest; sign in only if you want your progress and library saved.</p>
              </div>
              <Link href="/login" className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-medium hover:border-lime-400/60">
                <LogIn size={16} aria-hidden /> Sign in
              </Link>
            </div>
          ) : cw.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">Nothing in progress. Start an episode and it will appear here.</p>
          ) : (
            <ul className="rail">
              {cw.map((r) => {
                const pct = r.duration_seconds ? Math.min(100, Math.round((r.position_seconds / r.duration_seconds) * 100)) : 0;
                return (
                  <li key={r.episode_id} className="w-64 shrink-0">
                    <Link href={`/watch/${r.episode_id}`} className="block rounded-xl border border-line bg-ink-850 p-4 hover:border-lime-400/60">
                      <p className="line-clamp-1 font-medium">{r.episodes!.seasons!.anime!.title}</p>
                      <p className="line-clamp-1 text-xs text-muted">Episode {r.episodes!.number}{r.episodes!.title ? ` · ${r.episodes!.title}` : ""}</p>
                      <div className="mt-3 h-1 overflow-hidden rounded bg-ink-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% watched`}><div className="h-full bg-lime-400" style={{ width: `${pct}%` }} /></div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {sections.map((s) => (
          <section key={s.key} aria-labelledby={`sec-${s.key}`}>
            <h2 id={`sec-${s.key}`} className="mb-3 text-xl font-bold">{s.title}</h2>
            {s.key === "genres" ? (
              s.genres && s.genres.length > 0
                ? <ul className="flex flex-wrap gap-2">{s.genres.map((g) => <li key={g}><Link href={`/search?genre=${encodeURIComponent(g)}`} className="inline-block rounded-full border border-line bg-ink-850 px-4 py-2 text-sm hover:border-lime-400/60 hover:text-lime-400">{g}</Link></li>)}</ul>
                : <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No genres yet.</p>
            ) : s.error ? (
              <p role="alert" className="rounded-xl border border-line bg-ink-850 p-4 text-sm text-muted">{s.error}</p>
            ) : s.items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">Nothing here yet.</p>
            ) : (
              <div className="rail">{s.items.map((a, idx) => <AnimeCard key={a.id} anime={a} priority={idx < 4 && s.key === sections[0]?.key} />)}</div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
