import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentActions, CommentForm, DeleteButton, ReactionBar, ReportButton } from "@/components/community/CommunityForms";
import { PostRating } from "@/components/social/PostRating";
import { requireFeature } from "@/lib/features";
import { getMe } from "@/lib/auth/session";
import { buildThread, type Threaded } from "@/lib/community-text";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ postId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { postId } = await params;
  if (!UUID.test(postId) || !supabaseConfigured()) return { title: "Post" };
  const { data } = await (await createUserClient()).from("community_posts").select("title").eq("id", postId).maybeSingle();
  return { title: (data?.title as string | undefined) ?? "Post" };
}

export default async function PostPage({ params, searchParams }: Props) {
  await requireFeature("community");
  const { postId } = await params;
  const sp = await searchParams;
  const imageError = typeof sp.imageError === "string" ? sp.imageError.slice(0, 120) : undefined;
  const imagePending = sp.image === "pending";
  if (!UUID.test(postId) || !supabaseConfigured()) notFound();
  const sb = await createUserClient();
  const me = await getMe().catch(() => null);

  const { data: post } = await sb.from("community_posts").select("id,title,body,link_url,image_url,is_locked,is_pinned,created_at,author_id,profiles(username,display_name)").eq("id", postId).maybeSingle();
  if (!post) notFound();
  const [{ data: comments }, { data: reactions }, { data: tagRows }, { data: ratingSummary }, { data: myRating }] = await Promise.all([
    sb.from("post_comments").select("id,body,created_at,author_id,parent_id,profiles(username,display_name)").eq("post_id", postId).order("created_at").limit(200),
    sb.from("post_reactions").select("user_id,kind").eq("post_id", postId),
    sb.from("post_tags").select("tag").eq("post_id", postId).order("tag"),
    sb.from("post_rating_summary").select("average,rating_count").eq("post_id", postId).maybeSingle(),
    me ? sb.from("post_ratings").select("score").eq("post_id", postId).eq("user_id", me.user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const tags = (tagRows ?? []).map((r) => r.tag as string);
  const counts: Record<string, number> = {};
  let mine: string | null = null;
  for (const r of reactions ?? []) { counts[r.kind as string] = (counts[r.kind as string] ?? 0) + 1; if (me && r.user_id === me.user.id) mine = r.kind as string; }
  const author = post.profiles as unknown as { username: string; display_name: string } | null;
  type C = { id: string; parentId: string | null; body: string; created_at: string; author_id: string; profiles: { username: string; display_name: string } | null };
  const flat: C[] = ((comments ?? []) as unknown as (Omit<C, "parentId"> & { parent_id: string | null })[]).map((c) => ({ ...c, parentId: c.parent_id }));
  const thread = buildThread(flat);
  const isMine = (id: string) => !!me && me.user.id === id;
  const canReply = !!me?.profile && !post.is_locked;
  const imageUrl = post.image_url as string | null;
  // Only the author, right after posting, is told about the picture's state (the queue itself is not readable by members).
  const own = isMine(post.author_id as string);
  function Node({ c }: { c: Threaded<C> }) {
    return (
      <li className={c.depth > 0 ? "ml-4 border-l border-line pl-3 sm:ml-6" : ""}>
        <div className="rounded-xl border border-line bg-ink-850 p-4">
          <p className="text-xs text-muted">{c.profiles ? <Link href={`/profile/${c.profiles.username}`} className="hover:text-lime-400">{c.profiles.display_name}</Link> : "Member"} · {new Date(c.created_at).toLocaleString()}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{c.body}</p>
          <CommentActions postId={postId} commentId={c.id} canReply={canReply} mine={isMine(c.author_id)} />
        </div>
        {c.children.length > 0 && <ul className="mt-2 grid gap-2">{c.children.map((k) => <Node key={k.id} c={k} />)}</ul>}
      </li>
    );
  }

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/community" className="text-sm text-muted hover:text-fg">← Community</Link>
      <h1 className="mt-2 text-2xl font-extrabold">{post.title as string}</h1>
      <p className="mt-1 text-xs text-muted">{author ? <Link href={`/profile/${author.username}`} className="hover:text-lime-400">{author.display_name}</Link> : "Member"} · {new Date(post.created_at as string).toLocaleString()}</p>
      {/* Plain text only: React escapes it, whitespace is preserved, no HTML/Markdown is ever interpreted. */}
      <p className="mt-4 whitespace-pre-wrap break-words leading-relaxed">{post.body as string}</p>
      {imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imageUrl} alt={`Picture attached to “${post.title as string}”`} loading="lazy" className="mt-4 max-h-[28rem] w-auto max-w-full rounded-xl border border-line" />}
      {own && imagePending && <p role="status" className="mt-3 rounded-lg border border-line p-3 text-xs text-muted">Your picture is waiting for the site owner’s approval and is not visible to others yet.</p>}
      {own && imageError && <p role="alert" className="mt-3 rounded-lg border border-line p-3 text-xs text-danger">Your post is published, but the picture was not: {imageError}</p>}
      {tags.length > 0 && <p className="mt-3 flex flex-wrap gap-2">{tags.map((g) => <Link key={g} href={`/community?tag=${encodeURIComponent(g)}`} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted hover:border-lime-400 hover:text-lime-300">#{g}</Link>)}</p>}
      {post.link_url && <p className="mt-3 text-sm"><a href={post.link_url as string} rel="nofollow ugc noopener noreferrer" target="_blank" className="break-all text-lime-400 underline">{post.link_url as string}</a> <span className="text-xs text-muted">(external link)</span></p>}
      <div className="mt-5 border-t border-line pt-4">
        <PostRating
          postId={postId}
          average={ratingSummary?.average == null ? null : Number(ratingSummary.average)}
          ratingCount={Number(ratingSummary?.rating_count ?? 0)}
          mine={myRating?.score == null ? null : Number(myRating.score)}
          canRate={!!me?.profile && !own}
          next={`/community/${postId}`}
        />
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><ReactionBar postId={postId} counts={counts} mine={mine} /><span className="flex items-center gap-3">{own && <DeleteButton targetType="post" targetId={postId} />}<ReportButton targetType="post" targetId={postId} /></span></div>

      <section className="mt-8" aria-labelledby="cm"><h2 id="cm" className="mb-3 font-bold">{flat.length} comment{flat.length === 1 ? "" : "s"}</h2>
        {post.is_locked ? <p className="mb-4 rounded-xl border border-line p-3 text-sm text-muted">This thread is locked.</p>
          : me?.profile ? <div className="mb-4"><CommentForm postId={postId} /></div>
          : <p className="mb-4 text-sm text-muted"><Link href={`/login?next=/community/${postId}`} className="text-lime-400 underline">Sign in</Link> to comment. You can read everything as a guest.</p>}
        <ul className="grid gap-3">{thread.map((c) => <Node key={c.id} c={c} />)}</ul>
      </section>
    </article>
  );
}
