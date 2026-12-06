"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { MoreHorizontal, Pencil, Plus, Share2, Trash2, X } from "lucide-react";
import { api, msg } from "@/lib/client/api";
import { PLAYLIST_LIMIT_MESSAGE } from "@/lib/validation";

/** Library ➕: create a playlist. Opens automatically from /library?create=1 (the header icon). */
export function CreatePlaylistButton() {
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState(params.get("create") === "1");
  const [name, setName] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true); setError(null);
    const r = await api<{ id: string }>("/api/playlists", "POST", { action: "create", name: name.trim(), isPublic });
    setBusy(false);
    if (!r.ok) { setError(r.status === 409 ? PLAYLIST_LIMIT_MESSAGE : msg(r)); return; }
    setName(""); setIsPublic(false); setOpen(false);
    router.replace("/library");
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:border-lime-400/60">
        <Plus size={16} aria-hidden /> New playlist
      </button>
    );
  }

  return (
    <div className="grid gap-2 rounded-2xl border border-line bg-ink-850 p-4">
      <label htmlFor="pl-name" className="text-sm font-medium">Playlist name</label>
      <input id="pl-name" value={name} autoFocus maxLength={60} onChange={(e) => setName(e.target.value)}
        className="min-h-11 rounded-xl border border-line bg-ink-900 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400" />
      <fieldset className="mt-1 grid gap-1.5">
        <legend className="mb-1 text-sm font-medium">Who can see it</legend>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="radio" name="vis" checked={!isPublic} onChange={() => setIsPublic(false)} className="accent-lime-400" /> Private
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="radio" name="vis" checked={isPublic} onChange={() => setIsPublic(true)} className="accent-lime-400" /> Public
        </label>
      </fieldset>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <div className="mt-1 flex gap-2">
        <button type="button" onClick={create} disabled={busy || name.trim().length === 0}
          className="min-h-11 flex-1 rounded-xl bg-lime-400 text-sm font-bold text-[#0a0f02] disabled:opacity-50">Create</button>
        <button type="button" onClick={() => { setOpen(false); setError(null); router.replace("/library"); }}
          className="min-h-11 rounded-xl border border-line px-4 text-sm text-muted">Cancel</button>
      </div>
    </div>
  );
}

/** Playlist page: the Private/Public label opens the edit sheet; the ⋯ menu repeats Edit, Share and Delete. */
export function PlaylistMenu({ id, name, isPublic, canDelete }: { id: string; name: string; isPublic: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [draftPublic, setDraftPublic] = useState(isPublic);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true); setError(null);
    const r = await api("/api/playlists", "POST", { action: "update", id, name: draftName.trim(), isPublic: draftPublic });
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return; }
    setSheet(false);
    router.refresh();
  }

  async function remove() {
    setBusy(true); setError(null);
    const r = await api("/api/playlists", "POST", { action: "delete", id });
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return; }
    router.push("/library");
    router.refresh();
  }

  async function share() {
    if (!isPublic) { setNote("Make this playlist public first, then you can share the link."); return; }
    const url = `${window.location.origin}/library/${id}`;
    if (navigator.share) { await navigator.share({ title: name, url }).catch(() => {}); return; }
    await navigator.clipboard.writeText(url).catch(() => {});
    setNote("Link copied");
  }

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => { setSheet(true); setMenu(false); }}
          className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted hover:border-lime-400/60 hover:text-fg">
          {isPublic ? "Public" : "Private"}
        </button>
        <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label="Playlist actions"
          className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-ink-850 hover:text-fg">
          <MoreHorizontal size={18} aria-hidden />
        </button>
      </div>

      {menu && (
        <div className="absolute right-0 top-12 z-20 w-44 overflow-hidden rounded-xl border border-line bg-ink-900 shadow-xl">
          <button type="button" onClick={() => { setSheet(true); setMenu(false); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm hover:bg-ink-850">
            <Pencil size={15} aria-hidden /> Edit
          </button>
          <button type="button" onClick={() => { void share(); setMenu(false); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm hover:bg-ink-850">
            <Share2 size={15} aria-hidden /> Share
          </button>
          {canDelete && (
            <button type="button" onClick={() => { setConfirming(true); setMenu(false); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-danger hover:bg-ink-850">
              <Trash2 size={15} aria-hidden /> Delete
            </button>
          )}
        </div>
      )}

      {note && <p role="status" className="mt-2 text-xs text-muted">{note}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}

      {confirming && (
        <div className="mt-3 grid gap-2 rounded-xl border border-danger/40 bg-ink-850 p-3">
          <p className="text-sm">Delete “{name}”? The anime stay in your library.</p>
          <div className="flex gap-2">
            <button type="button" onClick={remove} disabled={busy} className="min-h-11 flex-1 rounded-xl bg-danger text-sm font-bold text-ink-950 disabled:opacity-50">Delete</button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 rounded-xl border border-line px-4 text-sm text-muted">Cancel</button>
          </div>
        </div>
      )}

      {sheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={() => setSheet(false)} />
          <div role="dialog" aria-modal="true" aria-label="Edit playlist"
            className="relative w-full max-w-md rounded-t-2xl border border-line bg-ink-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Edit playlist</h2>
              <button type="button" onClick={() => setSheet(false)} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-ink-850">
                <X size={18} aria-hidden />
              </button>
            </div>
            <label htmlFor="ed-name" className="text-sm font-medium">Name</label>
            <input id="ed-name" value={draftName} maxLength={60} onChange={(e) => setDraftName(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-ink-850 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400" />
            <fieldset className="mt-3 grid gap-1.5">
              <legend className="mb-1 text-sm font-medium">Who can see it</legend>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="radio" name="evis" checked={!draftPublic} onChange={() => setDraftPublic(false)} className="accent-lime-400" /> Private
              </label>
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="radio" name="evis" checked={draftPublic} onChange={() => setDraftPublic(true)} className="accent-lime-400" /> Public
              </label>
            </fieldset>
            {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={save} disabled={busy || draftName.trim().length === 0}
                className="min-h-11 flex-1 rounded-xl bg-lime-400 text-sm font-bold text-[#0a0f02] disabled:opacity-50">Save</button>
              {canDelete && (
                <button type="button" onClick={() => { setSheet(false); setConfirming(true); }} className="min-h-11 rounded-xl border border-danger/50 px-4 text-sm text-danger">Delete</button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Reorder and remove inside a playlist the member owns. */
export function PlaylistItemControls({ playlistId, animeId, first, last }: { playlistId: string; animeId: string; first: boolean; last: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(action: "up" | "down" | "remove") {
    setBusy(true);
    await api("/api/playlists/items", "POST", { playlistId, animeId, action });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="mt-2 flex items-center gap-1.5">
      <button type="button" disabled={busy || first} onClick={() => run("up")} aria-label="Move up"
        className="grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:border-lime-400/60 disabled:opacity-30">↑</button>
      <button type="button" disabled={busy || last} onClick={() => run("down")} aria-label="Move down"
        className="grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:border-lime-400/60 disabled:opacity-30">↓</button>
      <button type="button" disabled={busy} onClick={() => run("remove")} aria-label="Remove from playlist"
        className="grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:border-danger/60 hover:text-danger disabled:opacity-30">
        <Trash2 size={14} aria-hidden />
      </button>
    </div>
  );
}
