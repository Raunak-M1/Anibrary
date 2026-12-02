import Link from "next/link";
import type { Metadata } from "next";
import { SearchX, TriangleAlert } from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { FilterPanel } from "@/components/anime/FilterPanel";
import { SearchBox } from "@/components/anime/SearchBox";
import { getFilterOptions, searchAnime } from "@/lib/catalog";
import { FORMATS, KINDS, SEASONS, SORTS, STATUSES, activeFilterCount, buildQuery, parseFilters } from "@/lib/search-params";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const f = parseFilters(await searchParams);
  const [result, options] = await Promise.all([searchAnime({ ...f, genre: f.genre || undefined, tag: f.tag || undefined, audio: f.audio || undefined, kind: f.kind || undefined, pageSize: 24 }), getFilterOptions()]);
  const filterCount = activeFilterCount(f);
  const hasFilters = !!f.q || filterCount > 0;
  const total = result.ok ? result.data.total : 0;
  const pages = Math.max(Math.ceil(total / 24), 1);
  const page = f.page;
  const href = (p: number) => buildQuery(f, p);

  const field = "h-10 rounded-lg border border-line bg-ink-850 px-3 text-sm focus:border-lime-400";
  const opt = (v: string) => v.replaceAll("_", " ").toLowerCase();
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Search</h1>

      {/* Plain GET form: works without JavaScript, URLs are shareable, back button works. */}
      <form action="/search" method="get" className="mt-4 rounded-2xl border border-line bg-ink-850 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <SearchBox defaultValue={f.q} />
          <label className="grid gap-1 text-xs text-muted">Sort
            <select name="sort" defaultValue={f.sort} className={field}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
            <button className="h-10 rounded-lg bg-lime-400 px-5 text-sm font-semibold text-on-accent hover:bg-lime-300">Apply</button>
            <Link href="/search" className="inline-flex h-10 items-center rounded-lg border border-line px-5 text-sm hover:border-lime-400/60">Reset</Link>
          </div>
        </div>
        <FilterPanel count={filterCount}>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <label className="grid gap-1 text-xs text-muted">Genre
              <select name="genre" defaultValue={f.genre} className={field}><option value="">Any</option>{options.genres.map((g) => <option key={g}>{g}</option>)}</select>
            </label>
            <label className="grid gap-1 text-xs text-muted">Tag
              <select name="tag" defaultValue={f.tag} className={field}><option value="">Any</option>{options.tags.map((g) => <option key={g}>{g}</option>)}</select>
            </label>
            <label className="grid gap-1 text-xs text-muted">Format
              <select name="format" defaultValue={f.format} className={field}><option value="">Any</option>{FORMATS.map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}</select>
            </label>
            <label className="grid gap-1 text-xs text-muted">Status
              <select name="status" defaultValue={f.status} className={field}><option value="">Any</option>{STATUSES.map((x) => <option key={x} value={x}>{opt(x)}</option>)}</select>
            </label>
            <label className="grid gap-1 text-xs text-muted">Season
              <select name="season" defaultValue={f.season} className={field}><option value="">Any</option>{SEASONS.map((x) => <option key={x} value={x}>{opt(x)}</option>)}</select>
            </label>
            <label className="grid gap-1 text-xs text-muted">Minimum rating
              <input name="minRating" type="number" min={0} max={10} step={0.5} defaultValue={f.minRating ?? ""} placeholder="Any" className={field} />
            </label>
            <label className="grid gap-1 text-xs text-muted">Released from
              <input name="yearFrom" type="number" min={1900} max={2100} defaultValue={f.yearFrom ?? ""} placeholder="Year" className={field} />
            </label>
            <label className="grid gap-1 text-xs text-muted">Released to
              <input name="yearTo" type="number" min={1900} max={2100} defaultValue={f.yearTo ?? ""} placeholder="Year" className={field} />
            </label>
            <label className="grid gap-1 text-xs text-muted">Audio language
              <select name="audio" defaultValue={f.audio} className={field}><option value="">Any</option>{options.languages.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
            </label>
            <label className="grid gap-1 text-xs text-muted">Sub or dub
              <select name="kind" defaultValue={f.kind} className={field}><option value="">Any</option>{KINDS.map((k) => <option key={k} value={k}>{k === "sub" ? "Subbed (original audio)" : "Dubbed"}</option>)}</select>
            </label>
            <div className="flex items-end gap-2 sm:col-span-2 lg:hidden">
              <button className="h-10 flex-1 rounded-lg bg-lime-400 px-5 text-sm font-semibold text-on-accent">Apply filters</button>
            </div>
          </div>
        </FilterPanel>
      </form>

      <div className="mt-6" aria-live="polite">
        {!result.ok ? (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-ink-850 p-6">
            <p className="flex items-center gap-2 font-semibold"><TriangleAlert size={18} className="text-danger" aria-hidden /> {result.error}</p>
            <Link href={href(page)} className="rounded-lg border border-line px-4 py-2 text-sm hover:border-lime-400/60">Retry</Link>
          </div>
        ) : result.data.items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-12 text-center">
            <SearchX size={28} className="text-muted" aria-hidden />
            <p className="font-semibold">No anime found</p>
            <p className="text-sm text-muted">{hasFilters ? "Try removing a filter or checking the spelling." : "The catalogue is empty."}</p>
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">{total.toLocaleString()} result{total === 1 ? "" : "s"}{result.source === "demo" && " · demo data"}</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] justify-items-center gap-x-3 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
              {result.data.items.map((a) => <AnimeCard key={a.id} anime={a} />)}
            </div>
            {pages > 1 && (
              <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3 text-sm">
                {page > 1 ? <Link href={href(page - 1)} className="rounded-lg border border-line px-4 py-2 hover:border-lime-400/60">Previous</Link> : <span />}
                <span className="text-muted">Page {page} of {pages}</span>
                {page < pages ? <Link href={href(page + 1)} className="rounded-lg border border-line px-4 py-2 hover:border-lime-400/60">Next</Link> : <span />}
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
