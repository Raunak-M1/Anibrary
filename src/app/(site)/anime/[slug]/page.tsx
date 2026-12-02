import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Star, TriangleAlert } from "lucide-react";
import { Play } from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { WatchlistControl } from "@/components/anime/WatchlistControl";
import { getMe } from "@/lib/auth/session";
import { getAnimeBySlug } from "@/lib/catalog";
import { supabaseConfigured } from "@/lib/config";
import { animeJsonLd, safeJsonLd } from "@/lib/seo";
import { createUserClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const r = await getAnimeBySlug(slug);
  if (!(r.ok && r.data)) return { title: "Anime" };
  const d = r.data;
  const img = d.backdropUrl ?? d.posterUrl;
  return {
    title: d.title, description: d.description?.slice(0, 160), alternates: { canonical: `/anime/${slug}` },
    openGraph: { type: "video.tv_show", title: d.title, description: d.description?.slice(0, 160), ...(img ? { images: [{ url: img }] } : {}) },
    ...(img ? { twitter: { card: "summary_large_image" as const, images: [img] } } : {}),
  };
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : null);
const RELATION: Record<string, string> = { SEQUEL: "Sequel", PREQUEL: "Prequel", SIDE_STORY: "Side story", SPIN_OFF: "Spin-off", ALTERNATIVE: "Alternative", RELATED: "Related" };
const fmtDuration = (s: number | null) => (s ? `${Math.round(s / 60)} min` : null);

export default async function AnimePage({ params }: Props) {
  const { slug } = await params;
  const r = await getAnimeBySlug(slug);
  if (!r.ok) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center" role="alert">
        <TriangleAlert className="mx-auto text-danger" aria-hidden />
        <p className="mt-3 font-semibold">{r.error}</p>
        <Link href={`/anime/${slug}`} className="mt-4 inline-block rounded-lg border border-line px-4 py-2 text-sm hover:border-lime-400/60">Retry</Link>
      </div>
    );
  }
  const a = r.data;
  if (!a) notFound();
  const episodeTotal = a.seasons.reduce((n, s) => n + s.episodes.length, 0);
  const firstEpisode = a.seasons.find((s) => s.episodes.length > 0)?.episodes[0];
  const isReal = /^[0-9a-f]{8}-/i.test(a.id); // demo-mode entries have no database id, so no library actions
  let signedIn = false;
  let current: string | null = null;
  if (isReal && supabaseConfigured()) {
    const me = await getMe().catch(() => null);
    signedIn = !!me?.profile;
    if (signedIn) {
      const sb = await createUserClient();
      const { data } = await sb.from("user_watchlists").select("status").eq("anime_id", a.id).maybeSingle();
      current = (data?.status as string | undefined) ?? null;
    }
  }

  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  const ld = animeJsonLd({ title: a.title, description: a.description, posterUrl: a.posterUrl, format: a.format, year: a.year, episodeCount: a.episodeCount, genres: a.genres, studio: a.studio, url: `${base}/anime/${slug}` });
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(ld) }} />
      <div className="relative overflow-hidden border-b border-line" style={{ background: "radial-gradient(800px 360px at 80% 0%, rgb(182 255 59 / 0.12), transparent 60%)" }}>
        {a.backdropUrl && (
          <>
            <Image src={a.backdropUrl} alt="" fill sizes="100vw" priority className="object-cover opacity-30" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/70 to-ink-950/30" aria-hidden />
          </>
        )}
        <div className="relative mx-auto grid max-w-[1500px] gap-6 px-4 py-10 sm:px-6 md:grid-cols-[13rem_1fr] md:py-14">
          <div className="relative mx-auto aspect-[2/3] w-40 overflow-hidden rounded-[var(--radius-card)] border border-line bg-ink-800 md:mx-0 md:w-52">
            {a.posterUrl ? <Image src={a.posterUrl} alt={`Poster for ${a.title}`} fill sizes="208px" priority className="object-cover" /> : <div className="absolute inset-0 grid place-items-center text-xs font-semibold uppercase tracking-widest text-muted/80" aria-hidden>No artwork</div>}
          </div>
          <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">
            {a.format.replace("_", " ")} {a.isDemo && <span className="ml-2 rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">DEMO</span>}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-5xl">{a.title}</h1>
          {a.altTitles.length > 0 && <p className="mt-1 text-sm text-muted">{a.altTitles.join(" · ")}</p>}
          <p className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-muted">
            {a.rating != null && <span className="inline-flex items-center gap-1 text-fg"><Star size={14} className="fill-lime-400 text-lime-400" aria-hidden />{a.rating.toFixed(1)}{a.ratingCount > 0 && <span className="text-muted"> ({a.ratingCount.toLocaleString()})</span>}</span>}
            {a.year && <span>{a.year}</span>}
            <span>{a.status.replaceAll("_", " ").toLowerCase()}</span>
            {a.episodeCount != null && <span>{a.episodeCount} episodes</span>}
            {a.studio && <span>{a.studio}</span>}
          </p>
          {a.genres.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">{a.genres.map((g) => <li key={g}><Link href={`/search?genre=${encodeURIComponent(g)}`} className="rounded-full border border-line px-3 py-1 text-xs hover:border-lime-400/60">{g}</Link></li>)}</ul>
          )}
          {a.description && <p className="mt-5 max-w-3xl leading-relaxed text-fg/90">{a.description}</p>}
          <div className="mt-6 flex flex-wrap items-start gap-3">
            {firstEpisode ? (
              <Link href={`/watch/${firstEpisode.id}`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 font-semibold text-on-accent transition hover:bg-lime-300"><Play size={18} aria-hidden className="fill-on-accent" /> Watch Now</Link>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-xl border border-dashed border-line px-5 py-3 text-sm text-muted">No episodes available yet</span>
            )}
            {isReal && <WatchlistControl animeId={a.id} current={current} signedIn={signedIn} next={`/anime/${a.slug}`} />}
          </div>
          {(a.languages.audio.length > 0 || a.languages.subtitles.length > 0) && (
            <dl className="mt-5 grid gap-2 text-sm">
              {a.languages.audio.length > 0 && <div className="flex flex-wrap items-center gap-2"><dt className="text-muted">Audio</dt>{a.languages.audio.map((l) => <dd key={`${l.kind}${l.label}`} className="rounded-full border border-line px-2.5 py-0.5 text-xs">{l.label} · {l.kind === "dub" ? "Dub" : "Sub"}</dd>)}</div>}
              {a.languages.subtitles.length > 0 && <div className="flex flex-wrap items-center gap-2"><dt className="text-muted">Subtitles</dt>{a.languages.subtitles.map((l) => <dd key={l} className="rounded-full border border-line px-2.5 py-0.5 text-xs">{l}</dd>)}</div>}
            </dl>
          )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6">
        <h2 className="text-xl font-bold">Episodes</h2>
        {episodeTotal === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line p-6 text-sm text-muted">No episodes have been published for this title yet.</p>
        ) : (
          a.seasons.filter((s) => s.episodes.length > 0).map((s) => (
            <section key={s.id} className="mt-5" aria-labelledby={`s-${s.id}`}>
              <h3 id={`s-${s.id}`} className="mb-2 text-sm font-semibold text-muted">{s.title ?? `Season ${s.number}`}</h3>
              <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {s.episodes.map((e) => (
                  <li key={e.id}>
                    <Link href={`/watch/${e.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-ink-850 p-2 pr-4 transition hover:border-lime-400/60">
                      <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-ink-800">
                        {e.thumbnailUrl ? <Image src={e.thumbnailUrl} alt="" fill sizes="96px" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-lg font-bold text-lime-400/70" aria-hidden>{e.number}</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1"><span className="font-semibold text-lime-400">{e.number}</span> <span className="ml-1.5">{e.title ?? `Episode ${e.number}`}</span></span>
                        <span className="block text-xs text-muted">{[fmtDate(e.releasedAt), fmtDuration(e.durationSeconds)].filter(Boolean).join(" · ")}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ))
        )}

        {a.related.length > 0 && (
          <section className="mt-10" aria-labelledby="rel">
            <h2 id="rel" className="mb-3 text-xl font-bold">Related anime</h2>
            <div className="rail">{a.related.map((r) => (
              <div key={r.anime.id} className="shrink-0"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-lime-400">{RELATION[r.relation] ?? "Related"}</p><AnimeCard anime={r.anime} /></div>
            ))}</div>
          </section>
        )}
        {a.recommended.length > 0 && (
          <section className="mt-10" aria-labelledby="rec">
            <h2 id="rec" className="mb-3 text-xl font-bold">You might also like</h2>
            <div className="rail">{a.recommended.map((r) => <AnimeCard key={r.id} anime={r} />)}</div>
          </section>
        )}
      </div>
    </article>
  );
}
