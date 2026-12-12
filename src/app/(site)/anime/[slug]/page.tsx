import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { MessagesSquare, PenLine, Play, Star, TriangleAlert } from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { DetailTabs } from "@/components/detail/DetailTabs";
import { ReadMore } from "@/components/detail/ReadMore";
import { RelatedGrid } from "@/components/detail/RelatedGrid";
import { ShareButton } from "@/components/social/ShareButton";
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
const fmtDuration = (s: number | null) => (s ? `${Math.round(s / 60)} min` : null);
const cap = (x: string) => x.replaceAll("_", " ").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-xl font-extrabold sm:text-2xl">{children}</h2>;
}
function Stat({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div className="rounded-xl bg-ink-800/80 px-4 py-4 text-center ring-1 ring-line transition hover:ring-lime-400/40">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-extrabold sm:text-3xl">{value ?? "—"}</p>
    </div>
  );
}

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
  const durations = a.seasons.flatMap((s) => s.episodes.map((e) => e.durationSeconds).filter((d): d is number => !!d));
  const avgDuration = durations.length ? Math.round(durations.reduce((x, y) => x + y, 0) / durations.length / 60) : null;
  const subCount = new Set(a.languages.audio.filter((l) => l.kind !== "dub").map((l) => l.label)).size + a.languages.subtitles.length;
  const dubCount = a.languages.audio.filter((l) => l.kind === "dub").length;
  const subtitle = a.altTitles[0] ?? null;
  const facts: [string, string | null][] = [
    ["Type", a.format.replace("_", " ")], ["Episodes", a.episodeCount != null ? String(a.episodeCount) : episodeTotal ? String(episodeTotal) : null],
    ["Duration", avgDuration ? `${avgDuration} min` : null], ["Status", cap(a.status)], ["Season", a.season ? `${cap(a.season)}${a.year ? ` ${a.year}` : ""}` : a.year ? String(a.year) : null],
    ["Studio", a.studio], ["Score", a.rating != null ? a.rating.toFixed(1) : null],
  ];
  const shownFacts = facts.filter(([, v]) => v);

  const episodesPanel = episodeTotal === 0 ? (
    <p className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">No episodes have been published for this title yet.</p>
  ) : (
    <div className="grid gap-6">
      {a.seasons.filter((s) => s.episodes.length > 0).map((s) => (
        <section key={s.id} aria-labelledby={`s-${s.id}`}>
          <h3 id={`s-${s.id}`} className="eyebrow mb-3">{s.title ?? `Season ${s.number}`} <span className="ml-1 text-muted">· {s.episodes.length} ep</span></h3>
          <ol className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {s.episodes.map((e) => (
              <li key={e.id}>
                <Link href={`/watch/${e.id}`} className="group flex items-center gap-3 rounded-xl bg-ink-800/70 p-2 pr-4 ring-1 ring-line transition hover:bg-ink-800 hover:ring-lime-400/60">
                  <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-ink-700">
                    {e.thumbnailUrl ? <Image src={e.thumbnailUrl} alt="" fill sizes="96px" className="object-cover" /> : <span className="display absolute inset-0 grid place-items-center text-2xl text-lime-400/70" aria-hidden>{e.number}</span>}
                    <span className="absolute inset-0 grid place-items-center bg-ink-950/50 opacity-0 transition group-hover:opacity-100" aria-hidden><Play size={18} className="fill-lime-400 text-lime-400" /></span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 font-semibold"><span className="text-lime-400">EP {e.number}</span> <span className="ml-1 group-hover:text-lime-300">{e.title ?? `Episode ${e.number}`}</span></span>
                    <span className="block text-xs text-muted">{[fmtDate(e.releasedAt), fmtDuration(e.durationSeconds)].filter(Boolean).join(" · ") || "\u00a0"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );

  const overview = (
    <div className="grid gap-9">
      {a.altTitles.length > 0 && (
        <section><Heading>Alternative Titles</Heading>
          <ul className="flex flex-wrap gap-2">{a.altTitles.map((t) => <li key={t} className="chip">{t}</li>)}</ul>
        </section>
      )}
      {a.studio && (
        <section><Heading>Studios</Heading>
          <ul className="flex flex-wrap gap-2">{a.studio.split(/\s*[,;]\s*/).filter(Boolean).map((t) => <li key={t} className="chip">{t}</li>)}</ul>
        </section>
      )}
      {a.tags.length > 0 && (
        <section><Heading>Tags</Heading>
          <ul className="flex flex-wrap gap-2">{a.tags.map((t) => <li key={t}><Link href={`/search?tag=${encodeURIComponent(t)}`} className="chip">{t}</Link></li>)}</ul>
        </section>
      )}
      {(a.languages.audio.length > 0 || a.languages.subtitles.length > 0) && (
        <section><Heading>Languages</Heading>
          <ul className="flex flex-wrap gap-2">
            {a.languages.audio.map((l) => <li key={`${l.kind}${l.label}`} className="chip">{l.label} <span className="text-xs font-bold text-lime-400">{l.kind === "dub" ? "DUB" : "SUB"}</span></li>)}
            {a.languages.subtitles.map((l) => <li key={`s-${l}`} className="chip">{l} <span className="text-xs font-bold text-muted">CC</span></li>)}
          </ul>
        </section>
      )}
      <section><Heading>Stats</Heading>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat label="Episodes" value={a.episodeCount ?? (episodeTotal || null)} />
          <Stat label="Duration" value={avgDuration ? `${avgDuration}m` : null} />
          <Stat label="Subbed" value={subCount || null} />
          <Stat label="Dubbed" value={dubCount || null} />
        </div>
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold sm:text-2xl">Discussions</h2>
          <Link href="/community/new" className="inline-flex items-center gap-1.5 text-sm font-bold text-lime-400 hover:text-lime-300"><PenLine size={16} aria-hidden /> Start a discussion</Link>
        </div>
        <Link href={`/community?q=${encodeURIComponent(a.title)}`} className="flex items-center gap-4 rounded-xl bg-ink-800/70 p-5 ring-1 ring-line transition hover:ring-lime-400/50">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lime-400/10 text-lime-400"><MessagesSquare size={20} aria-hidden /></span>
          <span><span className="block font-semibold">Talk about {a.title}</span><span className="text-sm text-muted">Theories, reviews and hot takes from the community.</span></span>
        </Link>
      </section>
      {a.related.length > 0 && <RelatedGrid items={a.related} current={a} />}
    </div>
  );

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(ld) }} />

      {/* Hero: blurred backdrop, centred poster on phones, poster + info side by side on wider screens. */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0" aria-hidden style={{ background: "radial-gradient(800px 380px at 50% 0%, rgb(182 255 59 / 0.10), transparent 60%)" }} />
        {(a.backdropUrl ?? a.posterUrl) && (
          <>
            <Image src={(a.backdropUrl ?? a.posterUrl)!} alt="" fill sizes="100vw" priority className={`object-cover object-top ${a.backdropUrl ? "opacity-40" : "scale-110 opacity-25 blur-2xl"}`} />
            <div className="absolute inset-0 bg-gradient-to-b from-ink-950/30 via-ink-950/80 to-ink-950" aria-hidden />
          </>
        )}
        <div className="relative mx-auto grid max-w-[1200px] gap-8 px-4 pb-8 pt-10 text-center sm:px-6 md:grid-cols-[16rem_1fr] md:items-end md:pt-16 md:text-left">
          <div className="relative mx-auto aspect-[2/3] w-56 overflow-hidden rounded-2xl bg-ink-800 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/10 md:mx-0 md:w-64">
            {a.posterUrl ? <Image src={a.posterUrl} alt={`Poster for ${a.title}`} fill sizes="256px" priority className="object-cover" /> : <div className="absolute inset-0 grid place-items-center text-xs font-semibold uppercase tracking-widest text-muted/80" aria-hidden>No artwork</div>}
          </div>
          <div className="min-w-0">
            {a.isDemo && <span className="mb-2 inline-block rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">DEMO</span>}
            <h1 className="text-3xl font-extrabold sm:text-5xl">{a.title}</h1>
            {subtitle && <p className="mt-2 text-lg font-bold italic text-lime-400">{subtitle}</p>}
            {a.rating != null && (
              <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-muted"><Star size={16} className="fill-lime-400 text-lime-400" aria-hidden /><span className="font-bold text-fg">{a.rating.toFixed(1)}</span>{a.ratingCount > 0 && <span>({a.ratingCount.toLocaleString()} ratings)</span>}</p>
            )}
            {a.description && <ReadMore text={a.description} className="mx-auto mt-4 max-w-3xl md:mx-0" />}
            {a.genres.length > 0 && (
              <ul className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start">{a.genres.map((g) => <li key={g}><Link href={`/search?genre=${encodeURIComponent(g)}`} className="inline-block rounded-full bg-lime-400/10 px-4 py-1.5 text-sm font-semibold text-lime-400 ring-1 ring-lime-400/20 transition hover:bg-lime-400/20">{g}</Link></li>)}</ul>
            )}
            <div className="mt-6 flex flex-wrap items-start justify-center gap-3 md:justify-start">
              {firstEpisode ? (
                <Link href={`/watch/${firstEpisode.id}`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-6 py-3 font-bold text-on-accent shadow-[0_10px_30px_-10px_rgb(182_255_59/0.6)] transition hover:bg-lime-300"><Play size={18} aria-hidden className="fill-on-accent" /> Watch Now</Link>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl border border-dashed border-line px-5 py-3 text-sm text-muted">No episodes available yet</span>
              )}
              {isReal && <WatchlistControl animeId={a.id} current={current} signedIn={signedIn} next={`/anime/${a.slug}`} />}
              <ShareButton path={`/anime/${a.slug}`} title={a.title} />
            </div>
            <ul className="mt-5 flex flex-wrap justify-center gap-2 md:justify-start" aria-label="Quick facts">
              {[a.format.replace("_", " "), a.episodeCount != null ? `${a.episodeCount} episodes` : null, avgDuration ? `${avgDuration} min` : null, cap(a.status), a.season && a.year ? `${cap(a.season)} ${a.year}` : a.year ? String(a.year) : null]
                .filter(Boolean).map((f) => <li key={f} className="rounded-lg border border-line-strong px-3 py-1 text-sm font-semibold">{f}</li>)}
            </ul>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1200px] gap-6 px-4 pb-14 sm:px-6">
        {shownFacts.length > 0 && (
          <dl className="panel grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:grid-cols-4 lg:grid-cols-7">
            {shownFacts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-sm text-muted">{k}</dt><dd className="mt-1 truncate text-base font-semibold sm:text-lg">{v}</dd></div>)}
          </dl>
        )}

        <DetailTabs tabs={[
          { key: "overview", label: "Overview", content: overview },
          { key: "episodes", label: "Episodes", count: episodeTotal, content: episodesPanel },
          { key: "related", label: "Related", count: a.related.length, content: a.related.length ? <RelatedGrid items={a.related} heading={false} initial={60} /> : <p className="text-sm text-muted">No related titles yet.</p> },
          { key: "recs", label: "Recommendations", count: a.recommended.length, content: a.recommended.length
            ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 [&_.anime-card]:w-full">{a.recommended.map((r) => <AnimeCard key={r.id} anime={r} />)}</div>
            : <p className="text-sm text-muted">No recommendations yet.</p> },
        ]} />
      </div>
    </article>
  );
}
