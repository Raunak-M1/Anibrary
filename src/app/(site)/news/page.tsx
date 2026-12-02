import type { Metadata } from "next";
import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { safeTerm } from "@/lib/search-params";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "News", description: "Announcements and updates." };
export const dynamic = "force-dynamic";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireFeature("news");
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">News needs the database to be configured.</div>;
  const sp = await searchParams;
  const sb = await createUserClient();
  const cat = one(sp.cat).slice(0, 40);
  const term = safeTerm(one(sp.q));
  const { data: catRows } = await sb.from("news_articles").select("category").limit(500);
  const cats = [...new Set((catRows ?? []).map((r) => r.category as string).filter(Boolean))].sort();
  let query = sb.from("news_articles").select("slug,title,category,body,published_at").order("published_at", { ascending: false }).limit(30);
  if (cat && cats.includes(cat)) query = query.eq("category", cat);
  if (term) query = query.or(`title.ilike.%${term}%,body.ilike.%${term}%`);
  const { data, error } = await query;
  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-sm ${active ? "border-lime-400 text-lime-300" : "border-line text-muted"}`;
  const href = (c: string) => `/news?${new URLSearchParams({ ...(c ? { cat: c } : {}), ...(term ? { q: term } : {}) })}`;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">News</h1>
      <form action="/news" role="search" className="mt-4 flex gap-2">
        {cat && <input type="hidden" name="cat" value={cat} />}
        <input type="search" name="q" defaultValue={term} maxLength={80} placeholder="Search news" aria-label="Search news" className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink-850 px-3 text-sm outline-none focus:border-lime-400" />
        <button className="rounded-lg border border-line px-4 text-sm hover:border-lime-400">Search</button>
      </form>
      {cats.length > 0 && <nav aria-label="Categories" className="mt-3 flex flex-wrap gap-2">
        <Link href={href("")} aria-current={!cat ? "page" : undefined} className={chip(!cat)}>All</Link>
        {cats.map((c) => <Link key={c} href={href(c)} aria-current={cat === c ? "page" : undefined} className={chip(cat === c)}>{c}</Link>)}
      </nav>}
      {error ? <p role="alert" className="mt-6 text-sm text-muted">Couldn’t load news. <Link href="/news" className="underline">Retry</Link></p>
        : (data ?? []).length === 0 ? <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">{term || cat ? "No news matches that." : "No news yet."}</p> : (
        <ul className="mt-6 grid gap-3">
          {(data ?? []).map((n) => (
            <li key={n.slug as string}>
              <Link href={`/news/${n.slug}`} className="block rounded-xl border border-line bg-ink-850 p-4 hover:border-lime-400/60">
                <p className="text-xs uppercase tracking-wider text-lime-400">{n.category as string} · <time dateTime={n.published_at as string}>{new Date(n.published_at as string).toLocaleDateString()}</time></p>
                <h2 className="mt-1 font-semibold">{n.title as string}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-muted">{(n.body as string).slice(0, 220)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
