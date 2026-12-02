"use client";

import { useEffect, useState } from "react";
import { inputCls } from "@/components/auth/ui";

export type PickerKind = "anime" | "season" | "episode" | "source" | "server" | "language";
interface Opt { value: string; label: string }
/** The chain of menus needed to reach each kind: pick the Anime, then its Season, then the Episode… */
const CHAIN: Record<PickerKind, PickerKind[]> = {
  anime: ["anime"], season: ["anime", "season"], episode: ["anime", "season", "episode"], source: ["anime", "season", "episode", "source"], server: ["server"], language: ["language"],
};
const NAME: Record<PickerKind, string> = { anime: "Anime", season: "Season", episode: "Episode", source: "Source", server: "Server", language: "Language" };

function useOptions(kind: PickerKind, parent: string, q: string, id = "", skip = false) {
  const [opts, setOpts] = useState<Opt[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (skip || (kind !== "anime" && kind !== "server" && kind !== "language" && !parent && !id)) { setOpts([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      const u = new URLSearchParams({ kind }); if (parent) u.set("parent", parent); if (q) u.set("q", q); if (id) u.set("id", id);
      try {
        const r = await fetch(`/api/admin/options?${u}`, { signal: ctl.signal });
        const d = (await r.json().catch(() => ({}))) as { options?: Opt[] };
        setOpts(r.ok ? d.options ?? [] : []);
      } catch { /* aborted or offline: keep the previous list */ }
      setLoading(false);
    }, kind === "anime" && q ? 250 : 0);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [kind, parent, q, id, skip]);
  return { opts, loading };
}

/** Menu-based replacement for pasting IDs. Shows the saved choice by name; "Change" opens the menus. */
export function Picker({ kind, value, onChange, id }: { kind: PickerKind; value: string; onChange: (v: string) => void; id: string }) {
  const chain = CHAIN[kind];
  const [changing, setChanging] = useState(!value);
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const current = useOptions(kind, "", "", value, !value || changing);

  const stepKind = (i: number) => chain[i]!;
  const levels = chain.map((k, i) => ({ k, i }));
  return (
    <div className="grid gap-2" id={id}>
      {value && !changing ? (
        <p className="flex flex-wrap items-center gap-2 text-sm"><span className="rounded-lg border border-line bg-ink-850 px-3 py-2">{current.opts[0]?.label ?? (current.loading ? "Loading…" : value)}</span>
          <button type="button" onClick={() => { setChanging(true); setSel([]); }} className="text-xs text-lime-400 underline">Change</button></p>
      ) : levels.map(({ k, i }) => (
        <Level key={k} kind={k} parent={i === 0 ? "" : sel[i - 1] ?? ""} q={i === 0 && k === "anime" ? q : ""} onQ={i === 0 && k === "anime" ? setQ : undefined}
          value={sel[i] ?? (i === chain.length - 1 ? value : "")} label={`${NAME[stepKind(i)]}${i === chain.length - 1 ? "" : " (to narrow down)"}`}
          onPick={(v) => { const next = [...sel.slice(0, i), v]; setSel(next); if (i === chain.length - 1) { onChange(v); } else if (value) onChange(""); }} />
      ))}
    </div>
  );
}

function Level({ kind, parent, q, onQ, value, label, onPick }: { kind: PickerKind; parent: string; q: string; onQ?: (s: string) => void; value: string; label: string; onPick: (v: string) => void }) {
  const { opts, loading } = useOptions(kind, parent, q);
  const waiting = kind !== "anime" && kind !== "server" && kind !== "language" && !parent;
  return (
    <div className="grid gap-1">
      {onQ && <input type="search" value={q} onChange={(e) => onQ(e.target.value)} placeholder="Type to search titles…" aria-label="Search anime" className={`${inputCls} h-9 text-sm`} />}
      <select value={value} disabled={waiting} onChange={(e) => onPick(e.target.value)} aria-label={label} className={inputCls}>
        <option value="">{waiting ? `Choose the previous step first` : loading ? "Loading…" : opts.length ? `— ${label} —` : "Nothing found"}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
