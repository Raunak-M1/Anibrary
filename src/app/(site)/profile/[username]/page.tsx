import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/account/Avatar";
import { BannerUpload } from "@/components/social/BannerUpload";
import { FollowButton } from "@/components/social/FollowButton";
import { LinksPill, type ProfileLink } from "@/components/social/LinksPill";
import { ShareButton } from "@/components/social/ShareButton";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { formatApr, shortCount, type Platform } from "@/lib/social";
import { createUserClient } from "@/lib/supabase/server";
import { USERNAME_RE } from "@/lib/validation";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: USERNAME_RE.test(username) ? `@${username}` : "Profile" };
}

export default async function ProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  if (!USERNAME_RE.test(username) || !supabaseConfigured()) notFound();

  const sb = await createUserClient();
  // RLS decides visibility: a private profile simply isn't returned, so it looks identical to "doesn't exist".
  const { data: p } = await sb.from("profiles")
    .select("id,username,display_name,bio,avatar_url,banner_url,points,created_at")
    .eq("username", username).maybeSingle();
  if (!p) notFound();

  const me = await getMe().catch(() => null);
  const isMe = me?.user.id === p.id;
  const tab = (Array.isArray((await searchParams).tab) ? "" : (await searchParams).tab) === "playlist" ? "playlist" : "posts";

  const [{ data: counts }, { data: apr }, { data: links }, { data: posts }, { data: playlists }, { data: mine }] = await Promise.all([
    sb.from("profile_follow_counts").select("followers,following").eq("user_id", p.id).maybeSingle(),
    sb.from("profile_apr").select("apr,rating_count").eq("user_id", p.id).maybeSingle(),
    sb.from("profile_links").select("platform,url,hidden").eq("user_id", p.id).order("position").limit(10),
    sb.from("community_posts").select("id,title,created_at").eq("author_id", p.id).order("created_at", { ascending: false }).limit(20),
    sb.from("playlists").select("id,name,playlist_items(count)").eq("user_id", p.id).eq("is_public", true).order("created_at", { ascending: false }).limit(30),
    me ? sb.from("follows").select("follower_id").eq("follower_id", me.user.id).eq("following_id", p.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const followers = Number(counts?.followers ?? 0);
  const following = Number(counts?.following ?? 0);
  const aprValue = formatApr(apr?.apr == null ? null : Number(apr.apr), Number(apr?.rating_count ?? 0));
  const myLinks = ((links ?? []) as { platform: string; url: string; hidden: boolean }[])
    .map((l) => ({ platform: l.platform as Platform, url: l.url, hidden: l.hidden }));
  const postList = (posts ?? []) as { id: string; title: string; created_at: string }[];
  const playlistList = (playlists ?? []) as unknown as { id: string; name: string; playlist_items: { count: number }[] }[];
  const banner = p.banner_url as string | null;
  const path = `/profile/${p.username as string}`;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 sm:px-6">
      <div className="relative -mx-4 h-32 overflow-hidden sm:-mx-6 sm:h-44 sm:rounded-b-2xl">
        {banner ? <Image src={banner} alt="" fill sizes="(max-width: 768px) 100vw, 768px" className="object-cover" priority />
          : <div aria-hidden className="h-full w-full bg-gradient-to-br from-lime-400/25 via-ink-850 to-ink-950" />}
      </div>

      <div className="-mt-10 flex items-end gap-4">
        <span className="rounded-full border-4 border-ink-950">
          <Avatar url={p.avatar_url as string | null} name={String(p.display_name)} size={80} />
        </span>
        {aprValue && (
          <span className="ml-auto mb-2 rounded-xl border border-lime-400/40 bg-lime-400/10 px-3 py-1.5 text-right">
            <span className="block text-[10px] uppercase tracking-wider text-muted">APR</span>
            <span className="block text-lg font-extrabold text-lime-300">{aprValue}</span>
            <span className="block text-[10px] text-muted">{Number(apr?.rating_count ?? 0)} rating{Number(apr?.rating_count ?? 0) === 1 ? "" : "s"}</span>
          </span>
        )}
      </div>

      <h1 className="mt-3 truncate text-2xl font-extrabold">{p.display_name as string}</h1>
      <p className="text-sm text-muted">@{p.username as string}</p>
      <p className="mt-1 text-sm text-muted">
        <strong className="text-fg">{shortCount(postList.length)}</strong> Posts ·{" "}
        <strong className="text-fg">{shortCount(followers)}</strong> followers ·{" "}
        <strong className="text-fg">{shortCount(following)}</strong> following
      </p>

      {p.bio ? <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-fg/90">{p.bio as string}</p>
        : isMe ? <Link href="/settings/account" className="mt-3 inline-block text-sm text-muted hover:text-lime-400">Add a short bio to make your profile your own ✏</Link> : null}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {isMe ? (
          <>
            <Link href="/community/new" className="inline-flex min-h-11 items-center rounded-xl bg-lime-400 px-4 text-sm font-bold text-[#0a0f02] hover:bg-lime-300">+ Post</Link>
            <Link href="/settings/account" className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm hover:border-lime-400/60">Edit profile</Link>
          </>
        ) : (
          <FollowButton userId={p.id as string} initialFollowing={!!mine} initialFollowers={followers} signedIn={!!me?.profile} next={path} />
        )}
        <LinksPill links={myLinks as ProfileLink[]} isOwner={isMe} />
        <span className="ml-auto"><ShareButton path={path} title={`${p.display_name as string} on ANIBRARY`} /></span>
      </div>

      {isMe && <div className="mt-4"><BannerUpload hasBanner={!!banner} /></div>}

      <nav aria-label="Profile sections" className="mt-7 flex gap-2 border-b border-line">
        {(["posts", "playlist"] as const).map((t) => (
          <Link key={t} href={`${path}?tab=${t}`} aria-current={tab === t ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm capitalize ${tab === t ? "border-lime-400 font-semibold text-lime-300" : "border-transparent text-muted hover:text-fg"}`}>
            {t}
          </Link>
        ))}
      </nav>

      {tab === "posts" ? (
        postList.length === 0 ? (
          <p className="mt-6 rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">No posts yet.</p>
        ) : (
          <ul className="mt-5 grid gap-2">
            {postList.map((x) => (
              <li key={x.id}>
                <Link href={`/community/${x.id}`} className="block rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm hover:border-lime-400/60">
                  <span className="block font-medium">{x.title}</span>
                  <span className="block text-xs text-muted">{new Date(x.created_at).toLocaleDateString()}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : playlistList.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">No public playlists.</p>
      ) : (
        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {playlistList.map((pl) => (
            <li key={pl.id}>
              <Link href={`/library/${pl.id}`} className="flex min-h-14 items-center justify-between rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm hover:border-lime-400/60">
                <span className="min-w-0 truncate font-medium">{pl.name}</span>
                <span className="shrink-0 text-xs text-muted">{pl.playlist_items?.[0]?.count ?? 0} anime</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
