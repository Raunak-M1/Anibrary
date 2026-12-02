"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, inputCls, primaryBtn } from "@/components/auth/ui";
import { Picker } from "./Picker";

const RELATIONS = ["SEQUEL", "PREQUEL", "SIDE_STORY", "SPIN_OFF", "ALTERNATIVE", "RELATED"] as const;
type Rel = { id: string; label: string; relation: (typeof RELATIONS)[number] };

export function AnimeLinksForm({ animeId, allGenres, genres, tags, related }: { animeId: string; allGenres: string[]; genres: string[]; tags: string[]; related: Rel[] }) {
  const router = useRouter();
  const [g, setG] = useState<string[]>(genres);
  const [newGenre, setNewGenre] = useState("");
  const [tagText, setTagText] = useState(tags.join(", "));
  const [rel, setRel] = useState<Rel[]>(related);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  const genreList = [...new Set([...allGenres, ...g])].sort((a, b) => a.localeCompare(b));

  async function addRelated(id: string) {
    setPick("");
    if (!id || id === animeId || rel.some((r) => r.id === id)) return;
    const r = await api<{ options?: { value: string; label: string }[] }>(`/api/admin/options?kind=anime&id=${id}`, "GET");
    setRel((x) => [...x, { id, label: r.data.options?.[0]?.label ?? id, relation: "RELATED" }]);
  }
  async function save() {
    setBusy(true); setSt(null);
    const tagsArr = tagText.split(",").map((s) => s.trim()).filter(Boolean);
    const r = await api("/api/admin/anime-links", "POST", { animeId, genres: g, tags: tagsArr, related: rel.map(({ id, relation }) => ({ id, relation })) });
    setBusy(false); setSt({ ok: r.ok, text: r.ok ? "Saved." : msg(r) });
    if (r.ok) router.refresh();
  }
  return (
    <div className="grid max-w-2xl gap-6">
      <fieldset className="grid gap-2"><legend className="font-bold">Genres</legend>
        <div className="flex flex-wrap gap-2">{genreList.map((n) => { const on = g.includes(n); return <label key={n} className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${on ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-line"}`}><input type="checkbox" checked={on} onChange={() => setG(on ? g.filter((x) => x !== n) : [...g, n])} className="sr-only" />{n}</label>; })}</div>
        <div className="flex gap-2"><input value={newGenre} onChange={(e) => setNewGenre(e.target.value)} maxLength={40} placeholder="New genre" aria-label="New genre" className={`${inputCls} h-9 max-w-xs`} />
          <button type="button" onClick={() => { const n = newGenre.trim(); if (n && !g.some((x) => x.toLowerCase() === n.toLowerCase())) setG([...g, n]); setNewGenre(""); }} className="rounded-lg border border-line px-3 text-sm">Add</button></div>
      </fieldset>
      <label className="grid gap-1 text-sm"><span className="font-bold">Tags</span><input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="comma, separated, tags" className={inputCls} /><span className="text-xs text-muted">New tags are created automatically.</span></label>
      <fieldset className="grid gap-2"><legend className="font-bold">Related anime</legend>
        {rel.length === 0 && <p className="text-sm text-muted">None yet.</p>}
        <ul className="grid gap-2">{rel.map((r, i) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-ink-850 px-3 py-2 text-sm"><span className="min-w-0 flex-1 truncate">{r.label}</span>
            <select aria-label={`Relation to ${r.label}`} value={r.relation} onChange={(e) => setRel(rel.map((x, j) => (j === i ? { ...x, relation: e.target.value as Rel["relation"] } : x)))} className="h-8 rounded-md border border-line bg-ink-900 px-2 text-xs">{RELATIONS.map((x) => <option key={x}>{x}</option>)}</select>
            <button type="button" onClick={() => setRel(rel.filter((_, j) => j !== i))} className="text-xs text-danger">Remove</button></li>))}</ul>
        <div><p className="mb-1 text-xs text-muted">Add one:</p><Picker key={rel.length} id="rel-add" kind="anime" value={pick} onChange={(v) => { setPick(v); void addRelated(v); }} /></div>
      </fieldset>
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button onClick={save} disabled={busy} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Save genres, tags and related</button>
    </div>
  );
}
