"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Picker, type PickerKind } from "./Picker";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, ghostBtn, inputCls, primaryBtn } from "@/components/auth/ui";

export interface ClientField { name: string; label: string; type: string; required?: boolean; options?: readonly string[]; hint?: string; immutable?: boolean; picker?: PickerKind }
type V = Record<string, unknown>;

/** Browser values → API values. The server re-validates everything; this only shapes types. */
function toApi(fields: ClientField[], v: V, mode: "create" | "update"): V {
  const out: V = {};
  for (const f of fields) {
    if (mode === "update" && f.immutable) continue;
    const raw = v[f.name];
    if (f.type === "bool") out[f.name] = !!raw;
    else if (f.type === "number") out[f.name] = raw === "" || raw === null || raw === undefined ? null : Number(raw);
    else if (f.type === "textlist") out[f.name] = String(raw ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
    else if (f.type === "numlist") out[f.name] = String(raw ?? "").split(/[\n,\s]+/).filter(Boolean).map(Number);
    else if (f.type === "datetime") { const t = String(raw ?? ""); out[f.name] = t ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`).toISOString() : null; } // inputs are UTC
    else out[f.name] = raw === undefined ? "" : raw;
  }
  return out;
}

export function ResourceForm({ resource, fields, initial, id, canDelete, backHref }: { resource: string; fields: ClientField[]; initial: V; id?: string | number; canDelete?: boolean; backHref: string }) {
  const router = useRouter();
  const mode = id === undefined ? "create" : "update";
  const [v, setV] = useState<V>(initial);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: string, x: unknown) => { setV((p) => ({ ...p, [k]: x })); setSt(null); };

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setSt(null);
    const values = toApi(fields, v, mode);
    const r = await api<{ id?: string }>(`/api/admin/${resource}`, "POST", mode === "create" ? { op: "create", values } : { op: "update", id, values });
    setBusy(false);
    if (!r.ok) { setSt({ ok: false, text: msg(r) }); return; }
    if (mode === "create") router.push(backHref); else { setSt({ ok: true, text: "Saved." }); router.refresh(); }
  }
  async function remove() {
    if (!window.confirm("Delete this permanently? This cannot be undone.")) return;
    setBusy(true);
    const r = await api(`/api/admin/${resource}`, "POST", { op: "delete", id });
    setBusy(false);
    if (r.ok) { router.push(backHref); router.refresh(); } else setSt({ ok: false, text: msg(r) });
  }

  return (
    <form onSubmit={submit} className="panel grid max-w-3xl gap-5 p-5 sm:p-6" noValidate>
      {fields.filter((f) => !(mode === "update" && f.immutable)).map((f) => {
        const idf = `f-${f.name}`;
        const label = <span className="text-sm font-medium">{f.label}{f.type === "datetime" && " (UTC)"}{f.required && <span className="text-danger"> *</span>}</span>;
        const hint = f.hint ? <span className="text-xs text-muted">{f.hint}</span> : null;
        if (f.type === "bool") return (
          <label key={f.name} className="flex items-center gap-3 text-sm"><input id={idf} type="checkbox" checked={!!v[f.name]} onChange={(e) => set(f.name, e.target.checked)} className="h-5 w-5 accent-lime-400" />{label}</label>
        );
        if (f.picker) return (
          <div key={f.name} className="grid gap-1">{label}<Picker id={idf} kind={f.picker} value={String(v[f.name] ?? "")} onChange={(x) => set(f.name, x)} />{hint}</div>
        );
        return (
          <label key={f.name} htmlFor={idf} className="grid gap-1">
            {label}
            {f.type === "textarea" ? <textarea id={idf} rows={5} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} className={`${inputCls} h-auto py-2`} />
              : f.type === "textlist" || f.type === "numlist" ? <textarea id={idf} rows={3} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} className={`${inputCls} h-auto py-2 font-mono`} />
              : f.type === "select" ? <select id={idf} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} className={inputCls}>{!f.required && <option value="">—</option>}{f.options?.map((o) => <option key={o} value={o}>{o}</option>)}</select>
              : <input id={idf} type={f.type === "number" ? "number" : f.type === "datetime" ? "datetime-local" : "text"} step={f.type === "number" ? "any" : undefined} value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} className={inputCls} autoComplete="off" spellCheck={false} />}
            {hint}
          </label>
        );
      })}
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <div className="sticky bottom-3 z-10 -mx-2 flex flex-wrap gap-2 rounded-xl border border-line bg-ink-900/90 p-2 backdrop-blur sm:bottom-4">
        <button disabled={busy} className={primaryBtn}>{busy && <Spinner />} {mode === "create" ? "Create" : "Save changes"}</button>
        {mode === "update" && canDelete && <button type="button" disabled={busy} onClick={remove} className={`${ghostBtn} border-danger/50 text-danger`}>Delete</button>}
      </div>
    </form>
  );
}
