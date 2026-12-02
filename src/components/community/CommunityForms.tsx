"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, Spinner, ghostBtn, inputCls, primaryBtn } from "@/components/auth/ui";

/** Scales an image down in the browser (long edge 1280 px) and re-encodes it as WebP under the 1 MB server limit. */
async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const b: Blob | null = await new Promise((res) => c.toBlob(res, "image/webp", q));
    if (b && b.size <= 1024 * 1024) return b;
  }
  throw new Error("too big");
}

export function NewPostForm({ categories }: { categories: { id: number; name: string }[] }) {
  const router = useRouter();
  const [v, setV] = useState({ title: "", body: "", linkUrl: "", categoryId: "", tags: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await api<{ id?: string }>("/api/community", "POST", { action: "post", title: v.title, body: v.body, linkUrl: v.linkUrl || undefined, categoryId: v.categoryId ? Number(v.categoryId) : null, tags: v.tags.split(/[\s,]+/).filter(Boolean) });
    if (!(r.ok && r.data.id)) { setBusy(false); setErr(msg(r)); return; }
    // The post is already saved; a picture that fails or is too big must not lose it. The Owner reviews pictures before they show.
    let q = "";
    if (file) {
      try {
        const blob = await shrinkImage(file);
        const fd = new FormData(); fd.set("postId", r.data.id); fd.set("file", blob, "image.webp");
        const up = await fetch("/api/community/image", { method: "POST", body: fd });
        q = up.ok ? "?image=pending" : `?imageError=${encodeURIComponent((((await up.json().catch(() => ({}))) as { message?: string }).message ?? "The picture could not be uploaded.").slice(0, 120))}`;
      } catch { q = "?imageError=The%20picture%20could%20not%20be%20read."; }
    }
    setBusy(false);
    router.push(`/community/${r.data.id}${q}`);
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="grid gap-1 text-sm">Title<input required minLength={3} maxLength={140} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={inputCls} /></label>
      <label className="grid gap-1 text-sm">Category
        <select value={v.categoryId} onChange={(e) => setV({ ...v, categoryId: e.target.value })} className={inputCls}><option value="">General</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Post<textarea required maxLength={10000} rows={7} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} className={`${inputCls} h-auto py-2`} /></label>
      <label className="grid gap-1 text-sm">Link (optional, https only)<input type="url" maxLength={500} value={v.linkUrl} onChange={(e) => setV({ ...v, linkUrl: e.target.value })} className={inputCls} placeholder="https://" /></label>
      <label className="grid gap-1 text-sm">Tags (optional, up to 5, separated by spaces or commas)<input maxLength={120} value={v.tags} onChange={(e) => setV({ ...v, tags: e.target.value })} className={inputCls} placeholder="spoilers, theory, naruto" /></label>
      <label className="grid gap-1 text-sm">Picture (optional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs text-muted" />
        <span className="text-xs text-muted">Shrunk to under 1 MB here. It appears on your post only after the site owner approves it.</span></label>
      <p className="text-xs text-muted">Don’t post links to pirated or unauthorized streams — they’re removed.</p>
      {err && <ErrorBox>{err}</ErrorBox>}
      <button disabled={busy} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Publish</button>
    </form>
  );
}

export function CommentForm({ postId, parentId, onDone }: { postId: string; parentId?: string; onDone?: () => void }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await api("/api/community", "POST", { action: "comment", postId, body, parentId });
    setBusy(false);
    if (r.ok) { setBody(""); onDone?.(); router.refresh(); } else setErr(msg(r));
  }
  const id = `cmt-${parentId ?? "top"}`;
  return (
    <form onSubmit={submit} className="grid gap-2">
      <label className="sr-only" htmlFor={id}>Add a comment</label>
      <textarea id={id} required maxLength={4000} rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={parentId ? "Write a reply…" : "Write a comment…"} className={`${inputCls} h-auto py-2`} />
      {err && <ErrorBox>{err}</ErrorBox>}
      <button disabled={busy || !body.trim()} className={`${primaryBtn} h-10 w-fit`}>{busy && <Spinner />} Comment</button>
    </form>
  );
}

const KINDS = [["like", "👍"], ["love", "❤️"], ["laugh", "😂"], ["wow", "😮"], ["sad", "😢"]] as const;
export function ReactionBar({ postId, counts, mine }: { postId: string; counts: Record<string, number>; mine: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function pick(kind: string) {
    setBusy(true); setErr(null);
    const r = await api("/api/community", "POST", { action: "react", postId, kind: mine === kind ? null : kind });
    setBusy(false);
    if (r.ok) router.refresh(); else setErr(r.status === 401 ? "Sign in to react." : msg(r));
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Reactions">
        {KINDS.map(([k, e]) => (
          <button key={k} disabled={busy} aria-pressed={mine === k} aria-label={`${k} (${counts[k] ?? 0})`} onClick={() => pick(k)}
            className={`rounded-full border px-3 py-1 text-sm disabled:opacity-50 ${mine === k ? "border-lime-400 bg-lime-400/15" : "border-line hover:border-lime-400/60"}`}>{e} {counts[k] ?? 0}</button>
        ))}
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-danger">{err}</p>}
    </div>
  );
}

export function ReportButton({ targetType, targetId }: { targetType: "post" | "comment"; targetId: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const r = await api("/api/community", "POST", { action: "report", targetType, targetId, reason });
    setBusy(false); setSt({ ok: r.ok, text: r.status === 401 ? "Sign in to report." : r.ok ? (r.data.message ?? "Report sent.") : msg(r) });
    if (r.ok) setOpen(false);
  }
  if (st?.ok) return <span className="text-xs text-lime-400">{st.text}</span>;
  return (
    <span className="inline-block">
      {!open ? <button onClick={() => setOpen(true)} className="text-xs text-muted hover:text-fg">Report</button> : (
        <span className="mt-2 grid gap-2">
          <label className="sr-only" htmlFor={`rp-${targetId}`}>Reason</label>
          <input id={`rp-${targetId}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="Why are you reporting this?" className={`${inputCls} h-9`} />
          <span className="flex gap-2"><button disabled={busy || reason.trim().length < 3} onClick={send} className={ghostBtn}>Send report</button><button onClick={() => setOpen(false)} className={ghostBtn}>Cancel</button></span>
          {st && !st.ok && <ErrorBox>{st.text}</ErrorBox>}
        </span>
      )}
    </span>
  );
}



/** Reply toggle + delete-own button for one comment. */
export function CommentActions({ postId, commentId, canReply, mine }: { postId: string; commentId: string; canReply: boolean; mine: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-3">
        {canReply && <button onClick={() => setOpen(!open)} aria-expanded={open} className="text-xs text-muted hover:text-fg">Reply</button>}
        {mine && <DeleteButton targetType="comment" targetId={commentId} />}
        <ReportButton targetType="comment" targetId={commentId} />
      </div>
      {open && <div className="mt-2"><CommentForm postId={postId} parentId={commentId} onDone={() => setOpen(false)} /></div>}
    </div>
  );
}

export function DeleteButton({ targetType, targetId }: { targetType: "post" | "comment"; targetId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function del() {
    if (!window.confirm(`Delete this ${targetType}? This cannot be undone.`)) return;
    setBusy(true); setErr(null);
    const r = await api("/api/community", "POST", { action: "delete", targetType, targetId });
    setBusy(false);
    if (!r.ok) { setErr(msg(r)); return; }
    if (targetType === "post") router.push("/community"); else router.refresh();
  }
  return <span><button disabled={busy} onClick={del} className="text-xs text-danger hover:underline disabled:opacity-50">Delete</button>{err && <span role="alert" className="ml-2 text-xs text-danger">{err}</span>}</span>;
}
