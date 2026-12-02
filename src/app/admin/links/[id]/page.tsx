import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnimeLinksForm } from "@/components/admin/AnimeLinksForm";
import { ImageUploader } from "@/components/admin/AdminActions";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AnimeLinksPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwnerPage();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const { data: a } = await db.from("anime").select("id,title,poster_url,backdrop_url").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [allGenres, g, t, rel] = await Promise.all([
    db.from("genres").select("name").order("name"),
    db.from("anime_genres").select("genres(name)").eq("anime_id", id),
    db.from("anime_tags").select("tags(name)").eq("anime_id", id),
    db.from("anime_relations").select("related_anime_id,relation,anime:related_anime_id(title)").eq("anime_id", id),
  ]);
  const nm = (rows: unknown[] | null, k: string) => ((rows ?? []) as Record<string, { name: string } | null>[]).map((r) => r[k]?.name).filter((x): x is string => !!x);
  return (
    <div className="grid gap-6">
      <div><Link href={`/admin/anime/${id}`} className="text-sm text-muted hover:text-fg">← Edit {a.title as string}</Link>
        <h1 className="mt-1 text-2xl font-extrabold">Artwork, genres, tags &amp; related — {a.title as string}</h1></div>
      <section className="grid max-w-2xl gap-4 sm:grid-cols-2" aria-label="Artwork">
        {([["poster", "Poster", a.poster_url], ["backdrop", "Backdrop", a.backdrop_url]] as const).map(([kind, label, url]) => (
          <div key={kind} className="grid content-start gap-2 rounded-xl border border-line bg-ink-850 p-3">
            <h2 className="text-sm font-bold">{label}</h2>
            {url ? <div className={`relative overflow-hidden rounded-lg bg-ink-800 ${kind === "poster" ? "aspect-[2/3] w-32" : "aspect-video w-full"}`}><Image src={url as string} alt="" fill sizes="320px" className="object-cover" unoptimized /></div> : <p className="text-xs text-muted">No {label.toLowerCase()} yet.</p>}
            <ImageUploader kind={kind} animeId={id} label={`Upload ${label.toLowerCase()}`} />
          </div>))}
      </section>
      <AnimeLinksForm animeId={id} allGenres={nm(allGenres.data, "name").length ? ((allGenres.data ?? []).map((r) => r.name as string)) : []}
        genres={nm(g.data, "genres")} tags={nm(t.data, "tags")}
        related={((rel.data ?? []) as unknown as { related_anime_id: string; relation: "SEQUEL" | "PREQUEL" | "SIDE_STORY" | "SPIN_OFF" | "ALTERNATIVE" | "RELATED"; anime: { title: string } | null }[]).map((r) => ({ id: r.related_anime_id, label: r.anime?.title ?? r.related_anime_id, relation: r.relation }))} />
    </div>
  );
}
