import "server-only";
import { TAGS, cachedPublic } from "./cache";
import { demoMode, supabaseConfigured } from "./config";
import { createAnonClient } from "./supabase/anon";
import { createUserClient } from "./supabase/server";

export interface AnimeCardData {
  id: string; slug: string; title: string; posterUrl: string | null; format: string; status: string;
  year: number | null; rating: number | null; episodeCount: number | null; isDemo: boolean;
}
export type Result<T> =
  | { ok: true; data: T; source: "database" | "demo" }
  | { ok: false; error: string };

const CARD_COLS = "id,slug,title,poster_url,format,status,release_year,rating,episode_count,is_demo";

interface Row { id: string; slug: string; title: string; poster_url: string | null; format: string; status: string; release_year: number | null; rating: number | string | null; episode_count: number | null; is_demo: boolean }
const toCard = (r: Row): AnimeCardData => ({
  id: r.id, slug: r.slug, title: r.title, posterUrl: r.poster_url, format: r.format, status: r.status,
  year: r.release_year, rating: r.rating == null ? null : Number(r.rating), episodeCount: r.episode_count, isDemo: r.is_demo,
});

export { FORMATS, STATUSES, SORTS, SEASONS } from "./search-params";
import { FORMATS, STATUSES, SEASONS, KINDS, safeTerm, type Sort } from "./search-params";
export type { Sort };
export interface Query {
  q?: string; genre?: string; tag?: string; year?: number; yearFrom?: number; yearTo?: number; minRating?: number;
  format?: string; status?: string; season?: string; audio?: string; kind?: string; sort?: Sort; page?: number; pageSize?: number;
}

export async function searchAnime(query: Query): Promise<Result<{ items: AnimeCardData[]; total: number }>> {
  const pageSize = Math.min(Math.max(query.pageSize ?? 24, 1), 60);
  const page = Math.max(query.page ?? 1, 1);
  if (!supabaseConfigured()) {
    return demoMode() ? demoSearch(query, page, pageSize) : { ok: false, error: "The catalogue database is not configured." };
  }
  try {
    const sb = await createUserClient();
    // Filters on related tables use inner-join embeds, so no id lists are built and URLs stay short.
    const embeds: string[] = [];
    if (query.genre) embeds.push("anime_genres!inner(genres!inner(name))");
    if (query.tag) embeds.push("anime_tags!inner(tags!inner(name))");
    const kind = (KINDS as readonly string[]).includes(query.kind ?? "") ? query.kind : undefined;
    if (query.audio || kind) embeds.push("seasons!inner(episodes!inner(video_sources!inner(audio_tracks!inner(kind,languages!inner(code)))))");
    let qb = sb.from("anime").select([CARD_COLS, ...embeds].join(","), { count: "exact" });
    const term = query.q ? safeTerm(query.q) : "";
    if (term) {
      const like = `%${term}%`;
      qb = qb.or(`title.ilike.${like},title_english.ilike.${like},title_native.ilike.${like},search_alt.ilike.${like}`);
    }
    if (query.genre) qb = qb.eq("anime_genres.genres.name", query.genre);
    if (query.tag) qb = qb.eq("anime_tags.tags.name", query.tag);
    if (query.audio) qb = qb.eq("seasons.episodes.video_sources.audio_tracks.languages.code", query.audio);
    if (kind) qb = qb.eq("seasons.episodes.video_sources.audio_tracks.kind", kind);
    if (query.year) qb = qb.eq("release_year", query.year);
    if (query.yearFrom) qb = qb.gte("release_year", query.yearFrom);
    if (query.yearTo) qb = qb.lte("release_year", query.yearTo);
    if (query.minRating !== undefined) qb = qb.gte("rating", query.minRating);
    if (query.format && (FORMATS as readonly string[]).includes(query.format)) qb = qb.eq("format", query.format);
    if (query.status && (STATUSES as readonly string[]).includes(query.status)) qb = qb.eq("status", query.status);
    if (query.season && (SEASONS as readonly string[]).includes(query.season)) qb = qb.eq("season", query.season);
    switch (query.sort ?? "popular") {
      case "rating": qb = qb.order("rating", { ascending: false, nullsFirst: false }); break;
      case "newest": qb = qb.order("created_at", { ascending: false }); break;
      case "year": qb = qb.order("release_year", { ascending: false, nullsFirst: false }); break;
      case "title": qb = qb.order("title", { ascending: true }); break;
      default: qb = qb.order("rating_count", { ascending: false });
    }
    const from = (page - 1) * pageSize;
    const { data, count, error } = await qb.range(from, from + pageSize - 1);
    if (error) return { ok: false, error: "Search failed. Please retry." };
    return { ok: true, source: "database", data: { items: (data as unknown as Row[]).map(toCard), total: count ?? 0 } };
  } catch {
    return { ok: false, error: "Search is temporarily unavailable." };
  }
}

export interface FilterOptions { genres: string[]; tags: string[]; languages: { code: string; label: string }[] }

const loadFilterOptions = cachedPublic("filter-options", TAGS.catalog, 300, async (): Promise<FilterOptions> => {
  const sb = createAnonClient(); // genres, tags and enabled languages are public data
  const [g, t, l] = await Promise.all([
    sb.from("genres").select("name").order("name"),
    sb.from("tags").select("name").order("name").limit(80),
    sb.from("languages").select("code,label").eq("enabled", true).order("sort_order"),
  ]);
  if (g.error || t.error || l.error) throw new Error("filter options read failed");
  return {
    genres: (g.data ?? []).map((r) => r.name as string),
    tags: (t.data ?? []).map((r) => r.name as string),
    languages: (l.data ?? []).map((r) => ({ code: r.code as string, label: r.label as string })),
  };
});

/** Choices for the filter panel come from the database (cached 5 minutes; an Owner edit clears it); with no database there are simply no choices (nothing is invented). */
export async function getFilterOptions(): Promise<FilterOptions> {
  if (!supabaseConfigured()) return { genres: [], tags: [], languages: [] };
  try { return await loadFilterOptions(); } catch { return { genres: [], tags: [], languages: [] }; }
}

export interface Suggestion { slug: string; title: string; year: number | null; format: string }

/** Title suggestions for the search box. With no text it returns the most-followed titles (the "trending" list). */
export async function suggestTitles(q: string): Promise<Suggestion[]> {
  const term = safeTerm(q);
  if (!supabaseConfigured()) {
    if (!demoMode()) return [];
    return DEMO.filter((d) => !term || d.title.toLowerCase().includes(term.toLowerCase())).slice(0, 6).map(toSuggestion);
  }
  try {
    const sb = await createUserClient();
    let qb = sb.from("anime").select("slug,title,release_year,format").limit(6);
    if (term) {
      const like = `%${term}%`;
      qb = qb.or(`title.ilike.${like},title_english.ilike.${like},title_native.ilike.${like},search_alt.ilike.${like}`).order("rating_count", { ascending: false });
    } else {
      qb = qb.order("rating_count", { ascending: false });
    }
    const { data } = await qb;
    return (data ?? []).map((r) => ({ slug: r.slug as string, title: r.title as string, year: (r.release_year as number | null) ?? null, format: r.format as string }));
  } catch {
    return [];
  }
}
const toSuggestion = (d: AnimeCardData): Suggestion => ({ slug: d.slug, title: d.title, year: d.year, format: d.format });

export interface HomeSection { key: string; title: string; items: AnimeCardData[]; error?: string; genres?: string[] }

const DEFAULT_SECTIONS: { key: string; title: string }[] = [
  { key: "latest_episodes", title: "Latest Episodes" }, { key: "trending", title: "Trending Anime" },
  { key: "popular", title: "Popular Anime" }, { key: "new_on_site", title: "New on Site" },
  { key: "recently_added", title: "Recently Added" }, { key: "upcoming", title: "Upcoming Anime" },
  { key: "recommended", title: "Recommended Anime" }, { key: "popular_movies", title: "Popular Movies" },
  { key: "seasonal", title: "Seasonal Anime" }, { key: "genres", title: "Popular Genres" },
];

const SECTION_QUERY: Record<string, Query> = {
  trending: { sort: "popular", pageSize: 12 }, popular: { sort: "rating", pageSize: 12 },
  new_on_site: { sort: "newest", pageSize: 12 }, recently_added: { sort: "newest", pageSize: 12 },
  upcoming: { status: "NOT_YET_RELEASED", pageSize: 12 }, popular_movies: { format: "MOVIE", sort: "popular", pageSize: 12 },
  seasonal: { status: "RELEASING", pageSize: 12 }, recommended: { sort: "rating", pageSize: 12 },
  latest_episodes: { sort: "newest", pageSize: 12 },
};

/** Section list, titles, enabled flags and order come from the database (Owner-configurable). */
export async function getHomeSections(): Promise<{ sections: HomeSection[]; source: "database" | "demo" | "none" }> {
  let defs = DEFAULT_SECTIONS;
  if (supabaseConfigured()) {
    try {
      const sb = await createUserClient();
      const { data } = await sb.from("homepage_sections").select("key,title,sort_order").eq("enabled", true).order("sort_order");
      if (data && data.length) defs = data.filter((d) => d.key !== "continue_watching").map((d) => ({ key: d.key as string, title: d.title as string }));
    } catch { /* fall back to defaults */ }
  } else if (!demoMode()) {
    return { sections: [], source: "none" };
  }
  const sections = await Promise.all(defs.map(async (d): Promise<HomeSection> => {
    if (d.key === "genres") return { key: d.key, title: d.title, items: [], genres: (await getFilterOptions()).genres };
    const q = SECTION_QUERY[d.key];
    if (!q) return { key: d.key, title: d.title, items: [] };
    const r = await searchAnime(q);
    return r.ok ? { key: d.key, title: d.title, items: r.data.items } : { key: d.key, title: d.title, items: [], error: r.error };
  }));
  return { sections, source: supabaseConfigured() ? "database" : "demo" };
}

export interface HeroSlide extends AnimeCardData { genres: string[]; imageUrl: string | null; headline: string | null }

/** Hero slides: enabled Owner banners first (in their order), then featured titles. Artwork is the banner image or the anime backdrop. */
export async function getFeatured(): Promise<HeroSlide[]> {
  if (!supabaseConfigured()) return demoMode() ? DEMO.filter((d) => d.isDemo).slice(0, 3).map((d) => ({ ...d, genres: [], imageUrl: null, headline: null })) : [];
  try {
    const sb = await createUserClient();
    const cols = `${CARD_COLS},backdrop_url,anime_genres(genres(name))`;
    type Full = Row & { backdrop_url: string | null; anime_genres: { genres: { name: string } | null }[] };
    const slide = (r: Full, imageUrl: string | null, headline: string | null): HeroSlide => ({
      ...toCard(r), imageUrl: imageUrl ?? r.backdrop_url, headline,
      genres: (r.anime_genres ?? []).map((g) => g.genres?.name).filter((n): n is string => !!n).slice(0, 4),
    });
    const [banners, featured] = await Promise.all([
      sb.from("homepage_banners").select(`headline,image_url,sort_order,anime:anime_id(${cols})`).eq("enabled", true).not("anime_id", "is", null).order("sort_order").limit(6),
      sb.from("anime").select(cols).eq("is_featured", true).limit(6),
    ]);
    const out: HeroSlide[] = [];
    const seen = new Set<string>();
    for (const b of (banners.data ?? []) as unknown as { headline: string | null; image_url: string | null; anime: Full | null }[]) {
      if (b.anime && !seen.has(b.anime.id)) { seen.add(b.anime.id); out.push(slide(b.anime, b.image_url, b.headline)); }
    }
    for (const r of (featured.data ?? []) as unknown as Full[]) {
      if (!seen.has(r.id)) { seen.add(r.id); out.push(slide(r, null, null)); }
    }
    return out.slice(0, 6);
  } catch {
    return [];
  }
}

// ── Demo catalogue (clearly labelled in the UI; never used when Supabase is configured) ──
const DEMO: AnimeCardData[] = [
  { id: "demo-1", slug: "demo-lanternfall-academy", title: "Demo: Lanternfall Academy", posterUrl: null, format: "TV", status: "RELEASING", year: 2026, rating: 8.1, episodeCount: 12, isDemo: true },
  { id: "demo-2", slug: "demo-tidewalker", title: "Demo: Tidewalker", posterUrl: null, format: "TV", status: "FINISHED", year: 2025, rating: 7.9, episodeCount: 24, isDemo: true },
  { id: "demo-3", slug: "demo-paper-moons", title: "Demo: Paper Moons", posterUrl: null, format: "MOVIE", status: "FINISHED", year: 2024, rating: 8.4, episodeCount: 1, isDemo: true },
  { id: "demo-4", slug: "demo-static-hearts", title: "Demo: Static Hearts", posterUrl: null, format: "ONA", status: "NOT_YET_RELEASED", year: 2027, rating: null, episodeCount: null, isDemo: true },
];

function demoSearch(q: Query, page: number, pageSize: number): Result<{ items: AnimeCardData[]; total: number }> {
  let list = DEMO.slice();
  if (q.q) list = list.filter((d) => d.title.toLowerCase().includes(q.q!.toLowerCase()));
  if (q.year) list = list.filter((d) => d.year === q.year);
  if (q.format) list = list.filter((d) => d.format === q.format);
  if (q.status) list = list.filter((d) => d.status === q.status);
  if (q.yearFrom) list = list.filter((d) => d.year != null && d.year >= q.yearFrom!);
  if (q.yearTo) list = list.filter((d) => d.year != null && d.year <= q.yearTo!);
  if (q.minRating !== undefined) list = list.filter((d) => d.rating != null && d.rating >= q.minRating!);
  const total = list.length;
  return { ok: true, source: "demo", data: { items: list.slice((page - 1) * pageSize, page * pageSize), total } };
}

export interface AnimeDetail extends AnimeCardData {
  description: string | null; backdropUrl: string | null; studio: string | null; ratingCount: number; altTitles: string[];
  genres: string[]; tags: string[]; season: string | null;
  related: { relation: string; anime: AnimeCardData }[];
  recommended: AnimeCardData[];
  languages: { audio: { label: string; kind: string }[]; subtitles: string[] };
  seasons: { id: string; number: number; title: string | null; episodes: { id: string; number: number; title: string | null; durationSeconds: number | null; releasedAt: string | null; thumbnailUrl: string | null }[] }[];
}

export async function getAnimeBySlug(slug: string): Promise<Result<AnimeDetail | null>> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return { ok: true, source: "database", data: null };
  if (!supabaseConfigured()) {
    const d = demoMode() ? DEMO.find((x) => x.slug === slug) : undefined;
    return { ok: true, source: "demo", data: d ? { ...d, description: "Demo placeholder entry. Configure Supabase to see real catalogue data.", backdropUrl: null, studio: null, ratingCount: 0, altTitles: [], genres: [], tags: [], season: null, related: [], recommended: [], languages: { audio: [], subtitles: [] }, seasons: [] } : null };
  }
  try {
    const sb = await createUserClient();
    const { data, error } = await sb.from("anime")
      .select(`${CARD_COLS},description,backdrop_url,studio,rating_count,alt_titles,season,anime_genres(genres(name)),anime_tags(tags(name)),seasons(id,number,title,episodes(id,number,title,duration_seconds,released_at,thumbnail_url))`)
      .eq("slug", slug).maybeSingle();
    if (error) return { ok: false, error: "Could not load this anime." };
    if (!data) return { ok: true, source: "database", data: null };
    const r = data as unknown as Row & {
      description: string | null; backdrop_url: string | null; studio: string | null; rating_count: number; alt_titles: string[]; season: string | null;
      anime_genres: { genres: { name: string } | null }[];
      anime_tags: { tags: { name: string } | null }[] | null;
      seasons: { id: string; number: number; title: string | null; episodes: { id: string; number: number | string; title: string | null; duration_seconds: number | null; released_at: string | null; thumbnail_url: string | null }[] }[];
    };
    const genres = (r.anime_genres ?? []).map((g) => g.genres?.name).filter((n): n is string => !!n);
    const tags = (r.anime_tags ?? []).map((t) => t.tags?.name).filter((n): n is string => !!n);
    const extras = await loadExtras(sb, r.id, genres);
    return {
      ok: true, source: "database",
      data: {
        ...toCard(r), description: r.description, backdropUrl: r.backdrop_url, studio: r.studio, ratingCount: r.rating_count,
        altTitles: r.alt_titles ?? [], season: r.season, genres, tags, ...extras,
        seasons: (r.seasons ?? []).sort((a, b) => a.number - b.number).map((s) => ({
          id: s.id, number: s.number, title: s.title,
          episodes: (s.episodes ?? []).map((e) => ({ id: e.id, number: Number(e.number), title: e.title, durationSeconds: e.duration_seconds, releasedAt: e.released_at, thumbnailUrl: e.thumbnail_url })).sort((a, b) => a.number - b.number),
        })),
      },
    };
  } catch {
    return { ok: false, error: "Could not load this anime." };
  }
}

type Sb = Awaited<ReturnType<typeof createUserClient>>;

/** Related titles, same-genre recommendations and available languages. Each part fails soft to "nothing", never to fake data. */
async function loadExtras(sb: Sb, id: string, genres: string[]): Promise<Pick<AnimeDetail, "related" | "recommended" | "languages">> {
  const chain = "video_sources!inner(episodes!inner(seasons!inner(anime_id)))";
  const [rel, rec, audio, subs] = await Promise.all([
    sb.from("anime_relations").select(`relation,related:related_anime_id(${CARD_COLS})`).eq("anime_id", id).limit(12),
    genres.length
      ? sb.from("anime").select(`${CARD_COLS},anime_genres!inner(genres!inner(name))`).in("anime_genres.genres.name", genres).neq("id", id).order("rating", { ascending: false, nullsFirst: false }).limit(18)
      : Promise.resolve({ data: [] as unknown[] }),
    sb.from("audio_tracks").select(`kind,languages!inner(label),${chain}`).eq("video_sources.episodes.seasons.anime_id", id).limit(200),
    sb.from("subtitle_tracks").select(`languages!inner(label),${chain}`).eq("video_sources.episodes.seasons.anime_id", id).limit(200),
  ]);
  const related = ((rel.data ?? []) as unknown as { relation: string; related: Row | null }[])
    .filter((x) => x.related).map((x) => ({ relation: x.relation, anime: toCard(x.related!) }));
  const relatedIds = new Set(related.map((x) => x.anime.id));
  const recommended = ((rec.data ?? []) as unknown as Row[]).filter((x) => !relatedIds.has(x.id)).slice(0, 12).map(toCard);
  const audioSet = new Map<string, { label: string; kind: string }>();
  for (const a of (audio.data ?? []) as unknown as { kind: string; languages: { label: string } | null }[]) {
    if (a.languages) audioSet.set(`${a.kind}:${a.languages.label}`, { label: a.languages.label, kind: a.kind });
  }
  const subSet = new Set<string>();
  for (const s of (subs.data ?? []) as unknown as { languages: { label: string } | null }[]) if (s.languages) subSet.add(s.languages.label);
  return { related, recommended, languages: { audio: [...audioSet.values()], subtitles: [...subSet] } };
}

/** Related titles and same-genre recommendations for any anime id (used under the player). Empty when there is no database. */
export async function getRelatedForAnime(animeId: string): Promise<Pick<AnimeDetail, "related" | "recommended">> {
  if (!supabaseConfigured() || !/^[0-9a-f]{8}-/i.test(animeId)) return { related: [], recommended: [] };
  try {
    const sb = await createUserClient();
    const { data } = await sb.from("anime_genres").select("genres(name)").eq("anime_id", animeId);
    const genres = ((data ?? []) as unknown as { genres: { name: string } | null }[]).map((g) => g.genres?.name).filter((n): n is string => !!n);
    const { related, recommended } = await loadExtras(sb, animeId, genres);
    return { related, recommended };
  } catch {
    return { related: [], recommended: [] };
  }
}
