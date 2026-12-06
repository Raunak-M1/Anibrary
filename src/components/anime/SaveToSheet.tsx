"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, Plus, X } from "lucide-react";
import { api, msg } from "@/lib/client/api";
import { PLAYLIST_LIMIT_MESSAGE } from "@/lib/validation";

export interface SheetPlaylist { id: string; name: string; isPublic: boolean; kind: string; hasAnime: boolean }

/**
 * The "+" control on a card, anime page or player page.
 * With no custom playlist the anime goes straight into Watch later, with an Undo.
 * Guests are sent to Login; the server decides, so the button never guesses.
 */
export function SaveToSheet({
  animeId,
  next,
  variant = "icon",
}: {
  animeId: string;
  next: string;
  variant?: "icon" | "button";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<SheetPlaylist[] | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPublic, setNewPublic] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.querySelector<HTMLElement>("button, input")?.focus();
    return () => { document.body.style.overflow = prev; document.removeEventListener("keydown", onKey); };
  }, [open]);

  function toLogin() {
    router.push(`/login?next=${encodeURIComponent(next)}`);
  }

  async function load(): Promise<SheetPlaylist[] | null> {
    const r = await api<{ playlists: SheetPlaylist[] }>(`/api/playlists/for-anime?animeId=${animeId}`, "GET");
    if (r.ok) { setLists(r.data.playlists); return r.data.playlists; }
    if (r.status === 401) { toLogin(); return null; }
    setLists([]); setError(msg(r));
    return null;
  }

  async function start() {
    setBusy(true); setError(null);
    const all = await load();
    setBusy(false);
    if (!all) return;
    const custom = all.filter((p) => p.kind === "custom");
    if (custom.length === 0) {
      const r = await api("/api/playlists/items", "POST", { animeId, watchLater: true, action: "add" });
      if (r.ok) { setToast("Saved to Watch later"); router.refresh(); }
      else if (r.status === 401) toLogin();
      else setError(msg(r));
      return;
    }
    setOpen(true);
  }

  async function toggle(p: SheetPlaylist) {
    setBusy(true); setError(null);
    const r = await api("/api/playlists/items", "POST", { animeId, playlistId: p.id, action: p.hasAnime ? "remove" : "add" });
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return; }
    setLists((cur) => (cur ?? []).map((x) => (x.id === p.id ? { ...x, hasAnime: !x.hasAnime } : x)));
    router.refresh();
  }

  async function undo() {
    await api("/api/playlists/items", "POST", { animeId, watchLater: true, action: "remove" });
    setToast(null);
    router.refresh();
  }

  async function create() {
    setBusy(true); setError(null);
    const r = await api<{ id: string }>("/api/playlists", "POST", { action: "create", name: newName.trim(), isPublic: newPublic });
    setBusy(false);
    if (!r.ok) { setError(r.status === 409 ? PLAYLIST_LIMIT_MESSAGE : msg(r)); return; }
    setNewName(""); setCreating(false);
    await load();
    router.refresh();
  }

  const sorted = [...(lists ?? [])].sort((a, b) =>
    a.kind === "watch_later" ? -1 : b.kind === "watch_later" ? 1 : a.name.localeCompare(b.name));

  return (
    <>
      {variant === "button" ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={start}
          disabled={busy}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-line bg-ink-850/70 px-5 font-semibold hover:border-lime-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-50"
        >
          <Plus size={18} aria-hidden /> Save to…
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={start}
          disabled={busy}
          aria-label="Save to a playlist"
          className="grid h-9 w-9 place-items-center rounded-full border border-line bg-ink-950/80 text-fg backdrop-blur hover:border-lime-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-50"
        >
          <Plus size={18} aria-hidden />
        </button>
      )}

      {toast && (
        <div role="status" className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm shadow-xl md:bottom-6">
          <span>{toast}</span>
          <span className="flex gap-3">
            <button type="button" onClick={undo} className="font-semibold text-lime-400">Undo</button>
            <button type="button" onClick={() => { setToast(null); setOpen(true); }} className="text-muted hover:text-fg">Change</button>
          </span>
        </div>
      )}

      {error && !open && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={() => { setOpen(false); triggerRef.current?.focus(); }} />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Save to"
            className="relative w-full max-w-md rounded-t-2xl border border-line bg-ink-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Save to…</h2>
              <button type="button" onClick={() => { setOpen(false); triggerRef.current?.focus(); }} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-ink-850 hover:text-fg">
                <X size={18} aria-hidden />
              </button>
            </div>

            {lists === null ? (
              <div className="grid gap-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>
            ) : (
              <ul className="max-h-[50dvh] overflow-y-auto overscroll-contain">
                {sorted.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => toggle(p)}
                      disabled={busy}
                      aria-pressed={p.hasAnime}
                      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-ink-850 disabled:opacity-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="block text-xs text-muted">{p.kind === "watch_later" ? "Private" : p.isPublic ? "Public" : "Private"}</span>
                      </span>
                      {p.hasAnime
                        ? <BookmarkCheck size={20} className="shrink-0 text-lime-400" aria-hidden />
                        : <Bookmark size={20} className="shrink-0 text-muted" aria-hidden />}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}

            {creating ? (
              <div className="mt-3 grid gap-2 border-t border-line pt-3">
                <label className="text-sm font-medium" htmlFor="np-name">Playlist name</label>
                <input id="np-name" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60}
                  className="min-h-11 rounded-xl border border-line bg-ink-850 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400" />
                <label className="flex items-center gap-2 text-sm text-muted">
                  <input type="checkbox" checked={newPublic} onChange={(e) => setNewPublic(e.target.checked)} className="h-4 w-4 accent-lime-400" />
                  Public (anyone can open it)
                </label>
                <div className="flex gap-2">
                  <button type="button" onClick={create} disabled={busy || newName.trim().length === 0}
                    className="min-h-11 flex-1 rounded-xl bg-lime-400 text-sm font-bold text-[#0a0f02] disabled:opacity-50">Create</button>
                  <button type="button" onClick={() => setCreating(false)} className="min-h-11 rounded-xl border border-line px-4 text-sm text-muted">Cancel</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setCreating(true)}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium hover:bg-ink-850">
                <Plus size={16} aria-hidden /> New playlist
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
