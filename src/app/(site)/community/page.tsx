import type { Metadata } from "next";
import Link from "next/link";
import { requireFeature } from "@/lib/features";
import { getMe } from "@/lib/auth/session";
import { safeTerm } from "@/lib/search-params";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Community", description: "Discuss anime with other fans." };
export const dynamic = "force-dynamic";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PAGE = 20;

export default async function CommunityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireFeature("community");
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">The community needs the database to be configured.</div>;
  const sp = await searchParams;
  const cat = one(sp.cat);
  const page = Math.max(1, Math.min(500, parseInt(one(sp.page), 10) || 1));
  const sb = await createUserClient();
  const me = await getMe().catch(() => null);

  const q = safeTerm(one(sp.q));
  const tag = one(sp.tag).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24);
  const sort = one(sp.sort) === "trending" ? "trending" : "new";
  const { data: cats } = await sb.from("community_categories").select("id,slug,name").order("sort_order");
  const catId = (cats ?? []).find((c) => c.slug === cat)?.id as number | undefined;
  type Row = { id: string; title: string; created_at: string; is_pinned: boolean; is_locked: boolean; category_id: number | null; profiles: { username: string; display_name: string } | null; post_tags?: { tag: string }[] };
  const COLS = "id,title,created_at,is_pinned,is_locked,category_id,profiles(username,display_name),post_tags(tag)";
  // The tag filter needs an inner join so only posts with that tag come back.
  const cols = tag ? COLS.replace("post_tags(tag)", "post_tags!inner(tag)") : COLS;
  let posts: Row[] = []; let total = 0; let failed = false;
  if (sort === "trending") {
    // Ranking lives in the database (reactions + 2×comments, decayed by age). Fetch that page of ids, then the rows in that order.
    const { data: ranked, error: e1 } = await sb.rpc("trending_posts", { page_limit: PAGE, page_offset: (page - 1) * PAGE });
    const ids = ((ranked ?? []) as { post_id: string }[]).map((r) => r.post_id);
    if (e1) failed = true;
    else if (ids.length) {
      let tq = sb.from("community_posts").select(cols).in("id", ids);
      if (catId) tq = tq.eq("category_id", catId);
      if (tag) tq = tq.eq("post_tags.tag", tag);
      if (q) tq = tq.or(`title.ilike.%${q}%,body.ilike.%${q}%`);
      const { data, error } = await tq;
      if (error) failed = true;
      const byId = new Map(((data ?? []) as unknown as Row[]).map((r) => [r.id, r]));
      posts = ids.map((id) => byId.get(id)).filter((r): r is Row => !!r);
    }
    total = posts.length === PAGE ? page * PAGE + 1 : (page - 1) * PAGE + posts.length; // trending is a ranked window, not an exact count
  } else {
    let nq = sb.from("community_posts").select(cols, { count: "exact" })
      .order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
    if (catId) nq = nq.eq("category_id", catId);
    if (tag) nq = nq.eq("post_tags.tag", tag);
    if (q) nq = nq.or(`title.ilike.%${q}%,body.ilike.%${q}%`);
    const { data, count, error } = await nq;
    if (error) failed = true;
    posts = (data ?? []) as unknown as Row[]; total = count ?? 0;
  }
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (p: number, c = cat) => {
    const u = new URLSearchParams({ ...(c ? { cat: c } : {}), ...(q ? { q } : {}), ...(tag ? { tag } : {}), ...(sort === "trending" ? { sort } : {}), ...(p > 1 ? { page: String(p) } : {}) });
    return u.size ? `/community?${u}` : "/community";
  };
  const sortHref = (s: string) => { const u = new URLSearchParams({ ...(cat ? { cat } : {}), ...(q ? { q } : {}), ...(tag ? { tag } : {}), ...(s === "trending" ? { sort: s } : {}) }); return u.size ? `/community?${u}` : "/community"; };
  const error = failed;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Community</h1>
        <Link href={me?.profile ? "/community/new" : "/login?next=/community/new"} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300">{me?.profile ? "New post" : "Sign in to post"}</Link>
      </div>
      <form action="/community" role="search" className="mt-4 flex gap-2">
        {cat && <input type="hidden" name="cat" value={cat} />}{sort === "trending" && <input type="hidden" name="sort" value="trending" />}{tag && <input type="hidden" name="tag" value={tag} />}
        <input type="search" name="q" defaultValue={q} maxLength={80} placeholder="Search posts" aria-label="Search posts" className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink-850 px-3 text-sm outline-none focus:border-lime-400" />
        <button className="rounded-lg border border-line px-4 text-sm hover:border-lime-400">Search</button>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Sort">
        <Link href={sortHref("new")} aria-current={sort === "new" ? "true" : undefined} className={`rounded-full border px-3 py-1 ${sort === "new" ? "border-lime-400 text-lime-300" : "border-line text-muted"}`}>Newest</Link>
        <Link href={sortHref("trending")} aria-current={sort === "trending" ? "true" : undefined} className={`rounded-full border px-3 py-1 ${sort === "trending" ? "border-lime-400 text-lime-300" : "border-line text-muted"}`}>Trending</Link>
        {tag && <span className="text-muted">Tag: <strong className="text-lime-300">#{tag}</strong> <Link href={href(1).replace(/([?&])tag=[^&]*&?/, "$1").replace(/[?&]$/, "")} className="underline">clear</Link></span>}
      </div>
      <nav aria-label="Categories" className="mt-4 flex flex-wrap gap-2">
        <Link href="/community" aria-current={!cat ? "page" : undefined} className={`rounded-full border px-3 py-1 text-sm ${!cat ? "border-lime-400 text-lime-300" : "border-line text-muted"}`}>All</Link>
        {(cats ?? []).map((c) => <Link key={c.id as number} href={href(1, c.slug as string)} aria-current={cat === c.slug ? "page" : undefined} className={`rounded-full border px-3 py-1 text-sm ${cat === c.slug ? "border-lime-400 text-lime-300" : "border-line text-muted"}`}>{c.name as string}</Link>)}
      </nav>
      {error ? <p role="alert" className="mt-6 text-sm text-muted">Couldn’t load posts. <Link href="/community" className="underline">Retry</Link></p>
        : posts.length === 0 ? <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">{q || tag ? "No posts match that." : "No posts yet. Be the first to start a discussion."}</p> : (
        <ul className="mt-6 grid gap-2">
          {posts.map((p) => (
            <li key={p.id}>
              <Link href={`/community/${p.id}`} className="block rounded-xl border border-line bg-ink-850 px-4 py-3 hover:border-lime-400/60">
                <span className="font-medium">{p.is_pinned && <span className="mr-2 rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">PINNED</span>}{p.title}{p.is_locked && <span className="ml-2 text-xs text-muted">(locked)</span>}</span>
                <span className="mt-0.5 block text-xs text-muted">{p.profiles?.display_name ?? "Member"} · {new Date(p.created_at).toLocaleDateString()}{(p.post_tags ?? []).length > 0 && <> · {(p.post_tags ?? []).map((g) => `#${g.tag}`).join(" ")}</>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href(page - 1)} className="text-lime-400">← Newer</Link> : <span />}
          <span className="text-muted">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className="text-lime-400">Older →</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
