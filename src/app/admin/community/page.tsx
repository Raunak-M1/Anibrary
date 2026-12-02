import Link from "next/link";
import { ActionButton, AnnouncementForm, StatusSelect } from "@/components/admin/AdminActions";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function AdminCommunity() {
  await requireOwnerPage();
  const db = createAdminClient();
  const [reports, posts, queue] = await Promise.all([
    db.from("user_reports").select("id,target_type,target_id,reason,status,created_at").in("status", ["open", "reviewing"]).order("created_at").limit(50),
    db.from("community_posts").select("id,title,is_pinned,is_locked,hidden_at,deleted_at,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(30),
    db.from("post_image_queue").select("post_id,path,created_at,community_posts(title)").order("created_at").limit(20),
  ]);
  // Short-lived signed links so the Owner can look at a picture that is not public yet.
  const pending = await Promise.all((queue.data ?? []).map(async (q) => {
    const { data } = await db.storage.from("post-images-pending").createSignedUrl(q.path as string, 600);
    return { postId: q.post_id as string, title: ((q.community_posts as unknown as { title: string } | null)?.title) ?? "(post)", url: data?.signedUrl ?? null };
  }));
  return (
    <div className="grid gap-8">
      <h1 className="text-2xl font-extrabold">Community moderation</h1>
      <section aria-labelledby="img"><h2 id="img" className="mb-2 font-bold">Pictures waiting for approval</h2>
        {pending.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No pictures are waiting.</p> : (
          <ul className="grid gap-3 sm:grid-cols-2">{pending.map((p) => (
            <li key={p.postId} className="rounded-xl border border-line bg-ink-850 p-3 text-sm">
              {p.url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.url} alt={`Pending picture for ${p.title}`} className="max-h-64 w-full rounded-lg object-contain" /> : <p className="text-muted">Preview unavailable.</p>}
              <p className="mt-2 line-clamp-1 font-medium"><Link href={`/community/${p.postId}`} className="hover:text-lime-400">{p.title}</Link></p>
              <div className="mt-2 flex gap-2"><ActionButton payload={{ action: "post_image.review", postId: p.postId, op: "approve" }} label="Approve" /><ActionButton payload={{ action: "post_image.review", postId: p.postId, op: "reject" }} label="Reject" danger confirm="Reject this picture?" /></div>
            </li>))}</ul>)}
      </section>
      <section aria-labelledby="an"><h2 id="an" className="mb-2 font-bold">Send an announcement</h2><AnnouncementForm /></section>
      <section aria-labelledby="rp"><h2 id="rp" className="mb-2 font-bold">Open reports</h2>
        {(reports.data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No open reports.</p> : (
          <ul className="grid gap-2">{(reports.data ?? []).map((r) => (
            <li key={r.id as string} className="rounded-xl border border-line bg-ink-850 p-4 text-sm">
              <p><span className="rounded bg-ink-700 px-1.5 py-0.5 text-xs uppercase">{r.target_type as string}</span> <span className="font-mono text-xs text-muted">{r.target_id as string}</span></p>
              <p className="mt-1 whitespace-pre-wrap break-words">{r.reason as string}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {r.target_type === "post" && <><Link href={`/community/${r.target_id}`} className="text-xs text-lime-400 underline">View</Link><ActionButton payload={{ action: "post.set", postId: r.target_id, op: "hide" }} label="Hide post" /></>}
                {r.target_type === "episode_comment" && <ActionButton payload={{ action: "episode_comment.set", commentId: r.target_id, op: "hide" }} label="Hide comment" />}
                {r.target_type === "comment" && <ActionButton payload={{ action: "comment.set", commentId: r.target_id, op: "hide" }} label="Hide comment" />}
                <StatusSelect action="report.set" idKey="reportId" id={r.id as string} current={r.status as string} options={["open", "reviewing", "actioned", "dismissed"]} />
              </div>
            </li>))}</ul>)}
      </section>
      <section aria-labelledby="ps"><h2 id="ps" className="mb-2 font-bold">Recent posts</h2>
        <ul className="divide-y divide-line rounded-xl border border-line bg-ink-850">
          {(posts.data ?? []).map((p) => (
            <li key={p.id as string} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <Link href={`/community/${p.id}`} className="min-w-0 truncate font-medium hover:text-lime-400">{p.title as string}{p.hidden_at ? " (hidden)" : ""}{p.is_locked ? " 🔒" : ""}{p.is_pinned ? " 📌" : ""}</Link>
              <span className="flex flex-wrap gap-1.5">
                <ActionButton payload={{ action: "post.set", postId: p.id, op: p.hidden_at ? "unhide" : "hide" }} label={p.hidden_at ? "Unhide" : "Hide"} />
                <ActionButton payload={{ action: "post.set", postId: p.id, op: p.is_locked ? "unlock" : "lock" }} label={p.is_locked ? "Unlock" : "Lock"} />
                <ActionButton payload={{ action: "post.set", postId: p.id, op: p.is_pinned ? "unpin" : "pin" }} label={p.is_pinned ? "Unpin" : "Pin"} />
                <ActionButton payload={{ action: "post.set", postId: p.id, op: "remove" }} label="Remove" danger confirm="Remove this post from the site?" />
              </span>
            </li>))}
        </ul>
      </section>
    </div>
  );
}
