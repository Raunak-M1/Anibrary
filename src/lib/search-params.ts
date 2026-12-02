/** Pure helpers for the search page: parse and rebuild URL parameters. No server-only imports so tests can run them. */
export const FORMATS = ["TV", "MOVIE", "OVA", "ONA", "SPECIAL", "TV_SHORT"] as const;
export const STATUSES = ["RELEASING", "FINISHED", "NOT_YET_RELEASED", "CANCELLED", "HIATUS"] as const;
export const SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;
export const KINDS = ["sub", "dub"] as const;
export const SORTS = { popular: "Most popular", rating: "Top rated", newest: "Recently added", year: "Release year", title: "Title A–Z" } as const;
export type Sort = keyof typeof SORTS;

export interface Filters {
  q: string; genre: string; tag: string; format: string; status: string; season: string;
  yearFrom?: number; yearTo?: number; minRating?: number; audio: string; kind: string; sort: Sort; page: number;
}
type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const oneOf = <T extends string>(v: string, allowed: readonly T[]): string => ((allowed as readonly string[]).includes(v) ? v : "");
const num = (v: string, lo: number, hi: number): number | undefined => {
  if (v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined;
};

export function parseFilters(sp: Raw): Filters {
  const sort = one(sp.sort);
  const yf = num(one(sp.yearFrom) || one(sp.year), 1900, 2100);
  const yt = num(one(sp.yearTo) || one(sp.year), 1900, 2100);
  return {
    q: one(sp.q).trim().slice(0, 80),
    genre: one(sp.genre).slice(0, 40),
    tag: one(sp.tag).slice(0, 40),
    format: oneOf(one(sp.format), FORMATS),
    status: oneOf(one(sp.status), STATUSES),
    season: oneOf(one(sp.season), SEASONS),
    yearFrom: yf, yearTo: yt !== undefined && yf !== undefined && yt < yf ? yf : yt,
    minRating: num(one(sp.minRating), 0, 10),
    audio: /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(one(sp.audio)) ? one(sp.audio) : "",
    kind: oneOf(one(sp.kind), KINDS),
    sort: (sort in SORTS ? sort : "popular") as Sort,
    page: Math.max(Math.floor(Number(one(sp.page))) || 1, 1),
  };
}

/** Number of active filters (not counting the search text, sort or page). Used for the mobile "Filters (n)" badge. */
export function activeFilterCount(f: Filters): number {
  return [f.genre, f.tag, f.format, f.status, f.season, f.audio, f.kind].filter(Boolean).length
    + (f.yearFrom !== undefined ? 1 : 0) + (f.yearTo !== undefined ? 1 : 0) + (f.minRating !== undefined ? 1 : 0);
}

export function buildQuery(f: Filters, page: number): string {
  const u = new URLSearchParams();
  const entries: [string, string | number | undefined][] = [
    ["q", f.q], ["genre", f.genre], ["tag", f.tag], ["format", f.format], ["status", f.status], ["season", f.season],
    ["yearFrom", f.yearFrom], ["yearTo", f.yearTo], ["minRating", f.minRating], ["audio", f.audio], ["kind", f.kind],
    ["sort", f.sort === "popular" ? "" : f.sort], ["page", page > 1 ? page : undefined],
  ];
  for (const [k, v] of entries) if (v !== "" && v !== undefined) u.set(k, String(v));
  const s = u.toString();
  return s ? `/search?${s}` : "/search";
}

/** Keep only characters that are safe inside a PostgREST `or=` filter value (blocks filter injection). */
export const safeTerm = (s: string) => s.replace(/[^\p{L}\p{N}\s'\-:]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
