import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { Avatar } from "@/components/account/Avatar";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";
import { USERNAME_RE } from "@/lib/validation";

type Props = { params: Promise<{ username: string }> };
export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  if (!USERNAME_RE.test(username) || !supabaseConfigured()) notFound();
  const sb = await createUserClient();

  // RLS decides visibility: a private profile simply isn't returned, so it looks identical to "doesn't exist".
  const { data: p } = await sb.from("profiles").select("id,username,display_name,bio,avatar_url,points,created_at").eq("username", username).maybeSingle();
  if (!p) notFound();
  const me = await getMe();
  const isMe = me?.user.id === p.id;

  const [{ data: list }, { data: posts }, { data: recent }] = await Promise.all([
    // Returns rows only if the owner allows this viewer to see their watchlist (RLS).
    sb.from("user_watchlists").select("anime_id,status,is_favourite,anime(slug,title)").eq("user_id", p.id).order("updated_at", { ascending: false }).limit(60),
    sb.from("community_posts").select("id,title,created_at").eq("author_id", p.id).order("created_at", { ascending: false }).limit(5),
    // Returns rows only when the owner lets this viewer see their activity (checked inside the database function).
    sb.rpc("profile_recent_activity", { target: p.id, max_rows: 8 }),
  ]);
  const activity = (recent ?? []) as { anime_slug: string; anime_title: string; poster_url: string | null; episode_number: number | string; watched_at: string }[];
  const entries = (list ?? []) as unknown as { anime_id: string; status: string; is_favourite: boolean; anime: { slug: string; title: string } | null }[];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-4">
        <Avatar url={p.avatar_url as string | null} name={String(p.display_name)} size={64} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold">{p.display_name}</h1>
          <p className="text-sm text-muted">@{p.username} · joined {new Date(p.created_at as string).toLocaleDateString(undefined, { year: "numeric", month: "short" })} · {p.points} pts</p>
        </div>
        {isMe && <Link href="/settings/account" className="ml-auto rounded-lg border border-line px-3 py-2 text-sm hover:border-lime-400/60">Edit</Link>}
      </div>
      {p.bio && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-fg/90">{p.bio}</p>}

      <section className="mt-8" aria-labelledby="ra"><h2 id="ra" className="mb-2 font-bold">Recently watched</h2>
        {activity.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">{isMe ? "Nothing watched yet. Your activity is " + "visible only to the people you allow in Settings → Privacy." : "Nothing to show — no activity yet, or it is private."}</p> : (
          <ul className="rail">{activity.map((a) => (
            <li key={`${a.anime_slug}-${a.episode_number}`} className="w-28 shrink-0">
              <Link href={`/anime/${a.anime_slug}`} className="block">
                <span className="relative block aspect-[2/3] overflow-hidden rounded-lg border border-line bg-ink-800">
                  {a.poster_url ? <Image src={a.poster_url} alt="" fill sizes="112px" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[10px] font-semibold uppercase text-muted/70" aria-hidden>No art</span>}
                </span>
                <span className="mt-1 line-clamp-2 block text-xs font-medium">{a.anime_title}</span>
                <span className="block text-[11px] text-muted">Episode {Number(a.episode_number)}</span>
              </Link>
            </li>))}</ul>
        )}
      </section>
      {entries.some((e) => e.is_favourite && e.anime) && (
        <section className="mt-8" aria-labelledby="fav"><h2 id="fav" className="mb-2 font-bold">Favourites</h2>
          <ul className="flex flex-wrap gap-2">{entries.filter((e) => e.is_favourite && e.anime).map((e) => <li key={e.anime_id}><Link href={`/anime/${e.anime!.slug}`} className="inline-flex rounded-full border border-lime-400/40 px-3 py-1 text-sm hover:border-lime-400">{e.anime!.title}</Link></li>)}</ul>
        </section>
      )}
      <section className="mt-8" aria-labelledby="wl"><h2 id="wl" className="mb-2 font-bold">Watchlist</h2>
        {entries.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">{isMe ? "Your watchlist is empty." : "Nothing to show — empty, or this watchlist is private."}</p> : (
          <ul className="flex flex-wrap gap-2">{entries.filter((e) => e.anime).map((e) => <li key={e.anime_id}><Link href={`/anime/${e.anime!.slug}`} className="inline-flex gap-2 rounded-full border border-line px-3 py-1 text-sm hover:border-lime-400/60">{e.anime!.title}<span className="text-xs capitalize text-muted">{e.status}</span></Link></li>)}</ul>
        )}
      </section>
      <section className="mt-8" aria-labelledby="posts"><h2 id="posts" className="mb-2 font-bold">Community posts</h2>
        {(posts ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No posts yet.</p> : (
          <ul className="grid gap-2">{(posts ?? []).map((x) => <li key={x.id as string}><Link href={`/community/${x.id}`} className="block rounded-xl border border-line bg-ink-850 px-4 py-2 text-sm hover:border-lime-400/60">{x.title as string}</Link></li>)}</ul>
        )}
      </section>
    </div>
  );
}
