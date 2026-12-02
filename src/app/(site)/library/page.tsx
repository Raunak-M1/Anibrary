import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LibraryItemControls } from "@/components/account/LibraryItemControls";
import { LoginRequired } from "@/components/auth/LoginRequired";
import { getMe } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { WATCH_STATUSES } from "@/lib/validation";

export const metadata: Metadata = { title: "Library" };

interface Row {
  anime_id: string; status: string; is_favourite: boolean; added_at: string;
  anime: { id: string; slug: string; title: string; poster_url: string | null; format: string; release_year: number | null; rating: number | string | null; episode_count: number | null } | null;
}
const TABS = ["all", ...WATCH_STATUSES, "favourites"] as const;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await getMe();
  if (!me) return <LoginRequired feature="your library" next="/library" />;
  if (!me.profile) redirect("/signup/profile");

  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(one(sp.tab)) ? one(sp.tab) : "all";
  const q = one(sp.q).trim().slice(0, 80).toLowerCase();
  const sort = ["recent", "title", "rating"].includes(one(sp.sort)) ? one(sp.sort) : "recent";

  const sb = await createUserClient();
  const [listQ, progQ] = await Promise.all([
    sb.from("user_watchlists").select("anime_id,status,is_favourite,added_at,anime(id,slug,title,poster_url,format,release_year,rating,episode_count)").eq("user_id", me.user.id),
    sb.from("watch_progress").select("episodes(seasons(anime_id))").eq("user_id", me.user.id).eq("completed", true),
  ]);

  if (listQ.error) {
    return <div role="alert" className="mx-auto max-w-md px-4 py-16 text-center"><p className="font-semibold">Couldn’t load your library.</p><Link href="/library" className="mt-3 inline-block rounded-lg border border-line px-4 py-2 text-sm">Retry</Link></div>;
  }
  const rows = ((listQ.data ?? []) as unknown as Row[]).filter((r) => r.anime);
  const watched = new Map<string, number>();
  for (const p of (progQ.data ?? []) as unknown as { episodes: { seasons: { anime_id: string } | null } | null }[]) {
    const id = p.episodes?.seasons?.anime_id;
    if (id) watched.set(id, (watched.get(id) ?? 0) + 1);
  }

  const counts: Record<string, number> = { all: rows.length, favourites: rows.filter((r) => r.is_favourite).length };
  for (const s of WATCH_STATUSES) counts[s] = rows.filter((r) => r.status === s).length;
  const totalEpisodes = [...watched.values()].reduce((a, b) => a + b, 0);

  let shown = rows.filter((r) => (tab === "all" ? true : tab === "favourites" ? r.is_favourite : r.status === tab) && (!q || r.anime!.title.toLowerCase().includes(q)));
  shown = shown.sort((a, b) =>
    sort === "title" ? a.anime!.title.localeCompare(b.anime!.title)
    : sort === "rating" ? Number(b.anime!.rating ?? 0) - Number(a.anime!.rating ?? 0)
    : +new Date(b.added_at) - +new Date(a.added_at));

  const tabHref = (t: string) => { const u = new URLSearchParams({ tab: t, sort }); if (q) u.set("q", q); return `/library?${u}`; };
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Your Library</h1>
      <p className="mt-1 text-sm text-muted">{rows.length} anime · {totalEpisodes} episodes completed</p>

      <nav aria-label="Library lists" className="mt-4 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link key={t} href={tabHref(t)} aria-current={tab === t ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm capitalize ${tab === t ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-line text-muted hover:text-fg"}`}>
            {t} <span className="text-xs opacity-70">{counts[t] ?? 0}</span>
          </Link>
        ))}
      </nav>

      <form className="mt-4 flex flex-wrap gap-2" role="search" action="/library">
        <input type="hidden" name="tab" value={tab} />
        <label className="sr-only" htmlFor="lq">Search your library</label>
        <input id="lq" name="q" defaultValue={q} placeholder="Search your library…" maxLength={80} className="h-10 w-56 rounded-lg border border-line bg-ink-850 px-3 text-sm focus:border-lime-400" />
        <label className="sr-only" htmlFor="ls">Sort</label>
        <select id="ls" name="sort" defaultValue={sort} className="h-10 rounded-lg border border-line bg-ink-850 px-2 text-sm focus:border-lime-400">
          <option value="recent">Recently added</option><option value="title">Title A–Z</option><option value="rating">Top rated</option>
        </select>
        <button className="h-10 rounded-lg bg-lime-400 px-4 text-sm font-semibold text-on-accent hover:bg-lime-300">Apply</button>
      </form>

      {shown.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center">
          <p className="font-semibold">{rows.length === 0 ? "Your library is empty" : "Nothing matches"}</p>
          <p className="mt-1 text-sm text-muted">{rows.length === 0 ? "Open any anime and use “Add to Watchlist”." : "Try another list or clear the search."}</p>
          {rows.length === 0 && <Link href="/search" className="mt-4 inline-block rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent">Browse anime</Link>}
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-3 gap-y-6">
          {shown.map((r) => {
            const a = r.anime!;
            const done = watched.get(a.id) ?? 0;
            const pct = a.episode_count ? Math.min(100, Math.round((done / a.episode_count) * 100)) : 0;
            return (
              <li key={r.anime_id} className="min-w-0">
                <Link href={`/anime/${a.slug}`} className="group block">
                  <div className="relative aspect-[2/3] overflow-hidden rounded-[var(--radius-card)] border border-line bg-ink-800 group-hover:border-lime-400/60">
                    {a.poster_url ? <Image src={a.poster_url} alt="" fill sizes="160px" className="object-cover" /> : <div className="absolute inset-0 grid place-items-end p-2 text-xs text-muted">No artwork</div>}
                  </div>
                  <h2 className="mt-2 line-clamp-2 text-sm font-medium group-hover:text-lime-400">{a.title}</h2>
                </Link>
                <p className="text-xs text-muted">{done}{a.episode_count ? ` / ${a.episode_count}` : ""} episodes</p>
                {a.episode_count ? <div className="mt-1 h-1 overflow-hidden rounded bg-ink-700" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% watched`}><div className="h-full bg-lime-400" style={{ width: `${pct}%` }} /></div> : null}
                <LibraryItemControls animeId={a.id} status={r.status} isFavourite={r.is_favourite} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
