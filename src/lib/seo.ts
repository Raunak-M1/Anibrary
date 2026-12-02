/** Pure SEO helpers (tests can import them). */

/** JSON for a <script type="application/ld+json"> tag. "<" is escaped so nothing inside a title can close the tag. */
export const safeJsonLd = (o: unknown): string => JSON.stringify(o).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);

export interface AnimeLd { title: string; description?: string | null; posterUrl?: string | null; format: string; year?: number | null; episodeCount?: number | null; genres?: string[]; studio?: string | null; url: string }

/** schema.org structured data: Movie for films, TVSeries otherwise. Only fields we really have are included. */
export function animeJsonLd(a: AnimeLd): Record<string, unknown> {
  const movie = a.format === "MOVIE";
  const o: Record<string, unknown> = { "@context": "https://schema.org", "@type": movie ? "Movie" : "TVSeries", name: a.title, url: a.url };
  if (a.description) o.description = a.description.slice(0, 500);
  if (a.posterUrl) o.image = a.posterUrl;
  if (a.year) o.datePublished = String(a.year);
  if (a.genres?.length) o.genre = a.genres;
  if (a.studio) o.productionCompany = { "@type": "Organization", name: a.studio };
  if (!movie && a.episodeCount) o.numberOfEpisodes = a.episodeCount;
  return o;
}
