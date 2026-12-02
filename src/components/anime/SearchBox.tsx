"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Clock, Flame, Search, X } from "lucide-react";

interface Item { slug: string; title: string; year: number | null; format: string }
const KEY = "anibrary.recent-searches";

function readRecent(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : []; } catch { return []; }
}
function writeRecent(list: string[]) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 6))); } catch { /* storage unavailable: recent list just isn't kept */ } }

/** Search field with debounced, cancellable suggestions, recent searches (this browser only) and trending titles. The form still works without JavaScript. */
export function SearchBox({ defaultValue = "" }: { defaultValue?: string }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { setRecent(readRecent()); }, []);

  // Debounce 250 ms and cancel the previous request so a slow old answer can never overwrite a newer one.
  useEffect(() => {
    if (!open) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(value.trim())}`, { signal: ctl.signal });
        const data = (await res.json()) as { items?: Item[] };
        setItems(res.ok ? data.items ?? [] : []);
      } catch (e) { if ((e as Error).name !== "AbortError") setItems([]); }
      if (!ctl.signal.aborted) setLoading(false);
    }, value.trim() ? 250 : 0);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [value, open]);

  useEffect(() => {
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const term = value.trim();
  const rows: { key: string; label: string; sub?: string; run: () => void }[] = [
    ...(term ? [] : recent.map((r) => ({ key: `r-${r}`, label: r, sub: "recent", run: () => submit(r) }))),
    ...items.map((i) => ({ key: i.slug, label: i.title, sub: [i.format.replace("_", " "), i.year].filter(Boolean).join(" · "), run: () => { remember(i.title); router.push(`/anime/${i.slug}`); setOpen(false); } })),
  ];

  function remember(t: string) { const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 6); setRecent(next); writeRecent(next); }
  function submit(t: string) { const q = t.trim(); if (!q) return; remember(q); setValue(q); setOpen(false); router.push(`/search?q=${encodeURIComponent(q)}`); }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
    else if (e.key === "Escape") setOpen(false);
    else if (e.key === "Enter" && active >= 0 && rows[active]) { e.preventDefault(); rows[active]!.run(); }
  }

  return (
    <div ref={box} className="relative lg:col-span-2">
      <label htmlFor={id} className="grid gap-1 text-xs text-muted">Title
        <span className="relative block">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input id={id} name="q" value={value} maxLength={80} autoComplete="off" placeholder="Search by title…" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
            onChange={(e) => { setValue(e.target.value); setActive(-1); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey}
            className="h-10 w-full rounded-lg border border-line bg-ink-850 pl-9 pr-9 text-sm focus:border-lime-400" />
          {value && <button type="button" aria-label="Clear search" onClick={() => { setValue(""); setActive(-1); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-fg"><X size={16} /></button>}
        </span>
      </label>
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="Suggestions" className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-line bg-ink-900 shadow-xl">
          {!term && <li role="presentation" className="flex items-center gap-1.5 px-3 pt-2 text-[11px] uppercase tracking-wider text-muted">{recent.length > 0 && <><Clock size={12} aria-hidden /> Recent</>}</li>}
          {rows.map((r, i) => (
            <li key={r.key} id={`${id}-o${i}`} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={r.run} className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${i === active ? "bg-ink-800" : "hover:bg-ink-800"}`}>
                <span className="line-clamp-1">{r.label}</span><span className="shrink-0 text-xs text-muted">{r.sub}</span>
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="px-3 py-3 text-sm text-muted">{loading ? "Searching…" : term ? "No matching titles. Press Enter to search anyway." : "Start typing to search."}</li>}
          {!term && items.length > 0 && <li role="presentation" className="flex items-center gap-1.5 border-t border-line px-3 py-1.5 text-[11px] uppercase tracking-wider text-muted"><Flame size={12} aria-hidden /> Trending above</li>}
        </ul>
      )}
    </div>
  );
}
