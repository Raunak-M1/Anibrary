"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, inputCls, primaryBtn } from "@/components/auth/ui";

/** One-click moderation action. `confirm` guards destructive ones. */
export function ActionButton({ payload, label, confirm, danger }: { payload: Record<string, unknown>; label: string; confirm?: string; danger?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true); setErr(null);
    const r = await api("/api/admin/moderate", "POST", payload);
    setBusy(false);
    if (r.ok) router.refresh(); else setErr(msg(r));
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button onClick={go} disabled={busy} className={`rounded-md border px-2 py-1 text-xs disabled:opacity-50 ${danger ? "border-danger/50 text-danger" : "border-line hover:border-lime-400/60"}`}>{busy ? "…" : label}</button>
      {err && <span role="alert" className="text-xs text-danger">{err}</span>}
    </span>
  );
}

export function StatusSelect({ action, idKey, id, current, options }: { action: string; idKey: string; id: string; current: string; options: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function change(status: string) {
    setBusy(true); setErr(null);
    const r = await api("/api/admin/moderate", "POST", { action, [idKey]: id, status });
    setBusy(false);
    if (r.ok) router.refresh(); else setErr(msg(r));
  }
  return (
    <span className="inline-flex items-center gap-1">
      <select aria-label="Status" disabled={busy} defaultValue={current} onChange={(e) => change(e.target.value)} className="h-8 rounded-md border border-line bg-ink-850 px-2 text-xs">{options.map((o) => <option key={o}>{o}</option>)}</select>
      {err && <span role="alert" className="text-xs text-danger">{err}</span>}
    </span>
  );
}

export function UserStatusControl({ userId, current }: { userId: string; current: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function set(status: string) {
    if (status !== "active" && !window.confirm(`Set this user to “${status}”?`)) return;
    setBusy(true); setErr(null);
    const r = await api("/api/admin/moderate", "POST", { action: "user.status", userId, status, reason: reason || undefined });
    setBusy(false);
    if (r.ok) router.refresh(); else setErr(msg(r));
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" maxLength={500} className="h-8 w-40 rounded-md border border-line bg-ink-850 px-2 text-xs" />
      {(["active", "suspended", "banned"] as const).filter((s) => s !== current).map((s) => (
        <button key={s} disabled={busy} onClick={() => set(s)} className={`rounded-md border px-2 py-1 text-xs disabled:opacity-50 ${s === "banned" ? "border-danger/50 text-danger" : "border-line"}`}>{s === "active" ? "Reinstate" : s === "suspended" ? "Suspend" : "Ban"}</button>
      ))}
      <DeleteUserButton userId={userId} />
      {err && <span role="alert" className="text-xs text-danger">{err}</span>}
    </div>
  );
}

/** Permanent account deletion; the Owner must type the username to confirm. */
function DeleteUserButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  async function del() {
    const typed = window.prompt("This permanently deletes the account and its library, posts and comments. Type the username to confirm:");
    if (!typed) return;
    setErr(null);
    const r = await api("/api/admin/moderate", "POST", { action: "user.delete", userId, confirmUsername: typed });
    if (r.ok) router.refresh(); else setErr(msg(r));
  }
  return <><button onClick={del} className="rounded-md border border-danger/50 px-2 py-1 text-xs text-danger">Delete account</button>{err && <span role="alert" className="text-xs text-danger">{err}</span>}</>;
}

export function StaffReplyForm({ ticketId }: { ticketId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await api("/api/admin/moderate", "POST", { action: "ticket.reply", ticketId, body });
    setBusy(false);
    if (r.ok) { setBody(""); router.refresh(); } else setErr(msg(r));
  }
  return (
    <form onSubmit={submit} className="grid gap-2">
      <label className="sr-only" htmlFor="sr">Reply</label>
      <textarea id="sr" required rows={4} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputCls} h-auto py-2`} placeholder="Reply to the user…" />
      {err && <ErrorBox>{err}</ErrorBox>}
      <button disabled={busy || !body.trim()} className={`${primaryBtn} h-10 w-fit`}>{busy && <Spinner />} Send reply</button>
    </form>
  );
}

/** Generic JSON-less settings editor: simple typed fields → POST /api/admin/settings. */
export type SettingField = {
  name: string; label: string; type: "text" | "bool" | "color" | "number" | "url" | "select" | "multi"; nullable?: boolean;
  options?: readonly { value: string; label: string }[]; upload?: "logo" | "og"; hint?: string;
};
export function SettingForm({ settingKey, title, fields, initial }: { settingKey: string; title: string; fields: SettingField[]; initial: Record<string, unknown> }) {
  const router = useRouter();
  const [v, setV] = useState<Record<string, unknown>>(initial);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setSt(null);
    const value: Record<string, unknown> = { ...initial };
    for (const f of fields) value[f.name] = f.type === "multi" ? (Array.isArray(v[f.name]) ? v[f.name] : []) : f.type === "bool" ? !!v[f.name] : f.type === "number" ? (v[f.name] === "" || v[f.name] == null ? null : Number(v[f.name])) : String(v[f.name] ?? "");
    const r = await api("/api/admin/settings", "POST", { key: settingKey, value });
    setBusy(false); setSt({ ok: r.ok, text: r.ok ? "Saved." : msg(r) });
    if (r.ok) router.refresh();
  }
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-line bg-ink-850 p-5" noValidate>
      <h2 className="font-bold">{title}</h2>
      {fields.map((f) => f.type === "bool" ? (
        <label key={f.name} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={!!v[f.name]} onChange={(e) => { setV({ ...v, [f.name]: e.target.checked }); setSt(null); }} className="h-5 w-5 accent-lime-400" />{f.label}</label>
      ) : f.type === "multi" ? (
        <fieldset key={f.name} className="grid gap-1 text-sm"><legend className="mb-1">{f.label}</legend>
          {(f.options ?? []).map((o) => { const cur = (Array.isArray(v[f.name]) ? v[f.name] : []) as string[]; return (
            <label key={o.value} className="flex items-center gap-3"><input type="checkbox" checked={cur.includes(o.value)} onChange={(e) => { setV({ ...v, [f.name]: e.target.checked ? [...cur, o.value] : cur.filter((x) => x !== o.value) }); setSt(null); }} className="h-4 w-4 accent-lime-400" />{o.label}</label>); })}
          {f.hint && <span className="text-xs text-muted">{f.hint}</span>}</fieldset>
      ) : f.type === "select" ? (
        <label key={f.name} className="grid gap-1 text-sm">{f.label}
          <select value={String(v[f.name] ?? "")} onChange={(e) => { setV({ ...v, [f.name]: e.target.value }); setSt(null); }} className={inputCls}>{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
      ) : (
        <div key={f.name} className="grid gap-1 text-sm"><label className="grid gap-1">{f.label}
          <input type={f.type === "color" || f.type === "url" ? "text" : f.type} value={String(v[f.name] ?? "")} onChange={(e) => { setV({ ...v, [f.name]: e.target.value }); setSt(null); }} className={inputCls} autoComplete="off" /></label>
          {f.upload && <ImageUploader kind={f.upload} onUploaded={(url) => { setV({ ...v, [f.name]: url }); setSt(null); }} />}
          {f.hint && <span className="text-xs text-muted">{f.hint}</span>}</div>
      ))}
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button disabled={busy} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Save</button>
    </form>
  );
}

/** Sends one in-app announcement to every active member who has not switched announcements off. */
export function AnnouncementForm() {
  const router = useRouter();
  const [v, setV] = useState({ title: "", body: "", link: "" });
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!window.confirm("Send this announcement to all active members now? It cannot be recalled.")) return;
    setBusy(true); setSt(null);
    const r = await api<{ recipients?: number }>("/api/admin/moderate", "POST", { action: "announcement.send", title: v.title, body: v.body || undefined, link: v.link || undefined });
    setBusy(false);
    if (r.ok) { setSt({ ok: true, text: `Sent to ${r.data.recipients ?? 0} member(s).` }); setV({ title: "", body: "", link: "" }); router.refresh(); } else setSt({ ok: false, text: msg(r) });
  }
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-line bg-ink-850 p-4">
      <label className="grid gap-1 text-sm">Title<input required maxLength={140} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} className={inputCls} /></label>
      <label className="grid gap-1 text-sm">Message (optional)<textarea maxLength={300} rows={2} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} className={`${inputCls} h-auto py-2`} /></label>
      <label className="grid gap-1 text-sm">Link inside the site (optional)<input value={v.link} onChange={(e) => setV({ ...v, link: e.target.value })} placeholder="/news/my-update" className={inputCls} /></label>
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button disabled={busy || !v.title.trim()} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Send to all members</button>
    </form>
  );
}

/** Owner image upload. Poster/backdrop (with animeId) save straight onto the anime; logo/og hand the URL back to a form. */
export function ImageUploader({ kind, animeId, onUploaded, label }: { kind: "poster" | "backdrop" | "logo" | "og"; animeId?: string; onUploaded?: (url: string) => void; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true); setSt(null);
    const fd = new FormData(); fd.set("kind", kind); if (animeId) fd.set("animeId", animeId); fd.set("file", file);
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const d = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (res.ok && d.url) { setSt({ ok: true, text: animeId ? "Uploaded and saved." : "Uploaded. Press Save to keep it." }); onUploaded?.(d.url); if (animeId) router.refresh(); }
      else setSt({ ok: false, text: d.message ?? "Upload failed." });
    } catch { setSt({ ok: false, text: "Network error." }); }
    setBusy(false);
  }
  return (
    <div className="grid gap-1 text-xs text-muted">
      <label className="inline-flex items-center gap-2">{busy && <Spinner />}<span>{label ?? "Upload an image"} (PNG, JPEG or WebP, up to 3 MB)</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} className="text-xs" /></label>
      {st && <span role={st.ok ? "status" : "alert"} className={st.ok ? "text-lime-300" : "text-danger"}>{st.text}</span>}
    </div>
  );
}
