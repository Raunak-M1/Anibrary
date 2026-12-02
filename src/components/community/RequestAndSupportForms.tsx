"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, inputCls, primaryBtn } from "@/components/auth/ui";

export function RequestForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setSt(null);
    const r = await api("/api/requests", "POST", { title, notes: notes || undefined });
    setBusy(false); setSt({ ok: r.ok, text: msg(r) });
    if (r.ok) { setTitle(""); setNotes(""); router.refresh(); }
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="grid gap-1 text-sm">Anime title<input required minLength={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></label>
      <label className="grid gap-1 text-sm">Notes (optional)<textarea maxLength={1000} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputCls} h-auto py-2`} /></label>
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button disabled={busy} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Send request</button>
    </form>
  );
}

const CATS = [["playback", "Playback problem"], ["account", "Account"], ["bug", "Report a bug"], ["billing", "Billing"], ["other", "Other"]] as const;
export function NewTicketForm() {
  const router = useRouter();
  const [v, setV] = useState({ category: "playback", subject: "", body: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await api<{ id?: string }>("/api/support", "POST", { action: "open", ...v });
    setBusy(false);
    if (r.ok && r.data.id) router.push(`/support/${r.data.id}`); else setErr(msg(r));
  }
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="grid gap-1 text-sm">Topic<select value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} className={inputCls}>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Subject<input required minLength={3} maxLength={140} value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} className={inputCls} /></label>
      <label className="grid gap-1 text-sm">Describe the problem<textarea required maxLength={5000} rows={5} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} className={`${inputCls} h-auto py-2`} /></label>
      <p className="text-xs text-muted">Never include your password or one-time codes. We will never ask for them.</p>
      {err && <ErrorBox>{err}</ErrorBox>}
      <button disabled={busy} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Open ticket</button>
    </form>
  );
}

export function TicketReplyForm({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await api("/api/support", "POST", { action: "reply", ticketId, body });
    setBusy(false);
    if (r.ok) { setBody(""); router.refresh(); } else setErr(msg(r));
  }
  return (
    <form onSubmit={submit} className="grid gap-2">
      <label className="sr-only" htmlFor="rp">Reply</label>
      <textarea id="rp" required maxLength={5000} rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputCls} h-auto py-2`} placeholder="Write a reply…" />
      {err && <ErrorBox>{err}</ErrorBox>}
      <button disabled={busy || !body.trim()} className={`${primaryBtn} h-10 w-fit`}>{busy && <Spinner />} Send</button>
    </form>
  );
}
