"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, msg } from "@/lib/client/api";

export interface CommentView { id: string; body: string; createdAt: string; authorId: string; username: string | null; displayName: string | null }

export function EpisodeComments({ episodeId, comments, viewerId, signedIn, next }: { episodeId: string; comments: CommentView[]; viewerId: string | null; signedIn: boolean; next: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !body.trim()) return;
    setBusy(true); setNote(null);
    const r = await api("/api/episode-comments", "POST", { action: "create", episodeId, body });
    setBusy(false);
    if (r.ok) { setBody(""); router.refresh(); } else setNote({ ok: false, text: msg(r) });
  }
  async function act(payload: Record<string, unknown>, okText?: string) {
    const r = await api("/api/episode-comments", "POST", payload);
    if (r.ok) { if (okText) setNote({ ok: true, text: r.data.message ?? okText }); router.refresh(); } else setNote({ ok: false, text: msg(r) });
  }

  return (
    <section aria-labelledby="cmts" className="mt-8">
      <h2 id="cmts" className="text-lg font-bold">Comments <span className="text-sm font-normal text-muted">({comments.length})</span></h2>
      {signedIn ? (
        <form onSubmit={submit} className="mt-3 grid gap-2">
          <label htmlFor="ecmt" className="sr-only">Add a comment</label>
          <textarea id="ecmt" rows={3} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share your thoughts on this episode (spoilers welcome only if you tag them)…"
            className="w-full rounded-lg border border-line bg-ink-850 px-3 py-2 text-sm focus:border-lime-400" />
          <div className="flex items-center gap-3">
            <button disabled={busy || !body.trim()} className="h-9 rounded-lg bg-lime-400 px-4 text-sm font-semibold text-on-accent hover:bg-lime-300 disabled:opacity-50">{busy ? "Posting…" : "Post comment"}</button>
            <span className="text-xs text-muted">{body.length}/2000</span>
          </div>
        </form>
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-line p-4 text-sm text-muted">You can read comments as a guest. <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-lime-400 hover:underline">Sign in</Link> to comment.</p>
      )}
      {note && <p role={note.ok ? "status" : "alert"} className={`mt-2 text-sm ${note.ok ? "text-lime-300" : "text-danger"}`}>{note.text}</p>}
      {comments.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No comments yet.</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-xl border border-line bg-ink-850 p-3 text-sm">
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                {c.username ? <Link href={`/profile/${c.username}`} className="font-semibold text-fg hover:text-lime-400">{c.displayName ?? c.username}</Link> : <span className="font-semibold text-fg">Anonymous</span>}
                <time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</time>
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p>
              {signedIn && (
                <p className="mt-2 flex gap-3 text-xs">
                  {viewerId === c.authorId
                    ? <button type="button" onClick={() => { if (window.confirm("Delete your comment?")) void act({ action: "delete", commentId: c.id }); }} className="text-muted hover:text-danger">Delete</button>
                    : <button type="button" onClick={() => { const reason = window.prompt("Why are you reporting this comment?"); if (reason && reason.trim().length >= 3) void act({ action: "report", commentId: c.id, reason }, "Report sent."); }} className="text-muted hover:text-fg">Report</button>}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
