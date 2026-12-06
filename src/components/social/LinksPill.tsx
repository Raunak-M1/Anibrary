"use client";

import { useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, msg } from "@/lib/client/api";
import { PLATFORMS, PLATFORM_LABEL, type Platform } from "@/lib/social";

export interface ProfileLink { platform: Platform; url: string }

/** "Also find me": the first three icons, then a dropdown with every link. Own profile can add and remove. */
export function LinksPill({ links, isOwner }: { links: ProfileLink[]; isOwner: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState(false);
  const [platform, setPlatform] = useState<Platform>("instagram");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shown = links.slice(0, 3);
  const letter = (p: Platform) => PLATFORM_LABEL[p].charAt(0);

  async function save() {
    setBusy(true); setError(null);
    const r = await api("/api/social/links", "POST", { action: "save", platform, url: url.trim() });
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return; }
    setUrl(""); setEditor(false);
    router.refresh();
  }

  async function remove(p: Platform) {
    setBusy(true);
    await api("/api/social/links", "POST", { action: "remove", platform: p });
    setBusy(false);
    router.refresh();
  }

  const editorPanel = (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={() => setEditor(false)} />
      <div role="dialog" aria-modal="true" aria-label="Add a link"
        className="relative w-full max-w-md rounded-t-2xl border border-line bg-ink-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">Also find me</h2>
          <button type="button" onClick={() => setEditor(false)} aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-ink-850"><X size={18} aria-hidden /></button>
        </div>

        <label htmlFor="lk-platform" className="text-sm font-medium">Platform</label>
        <select id="lk-platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}
          className="mt-1 min-h-11 w-full rounded-xl border border-line bg-ink-850 px-3 text-sm">
          {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
        </select>

        <label htmlFor="lk-url" className="mt-3 block text-sm font-medium">Link</label>
        <input id="lk-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://"
          className="mt-1 min-h-11 w-full rounded-xl border border-line bg-ink-850 px-3 text-sm" />
        <p className="mt-1 text-xs text-muted">Must be an https link on that platform&rsquo;s own domain.</p>
        {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}

        <button type="button" onClick={save} disabled={busy || url.trim().length === 0}
          className="mt-4 min-h-11 w-full rounded-xl bg-lime-400 text-sm font-bold text-[#0a0f02] disabled:opacity-50">Save link</button>

        {links.length > 0 && (
          <ul className="mt-4 grid gap-1 border-t border-line pt-3">
            {links.map((l) => (
              <li key={l.platform} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate">{PLATFORM_LABEL[l.platform]}</span>
                <button type="button" onClick={() => remove(l.platform)} className="shrink-0 text-xs text-danger">Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  if (links.length === 0) {
    if (!isOwner) return <span className="rounded-full border border-line px-3 py-2 text-xs text-muted">No links</span>;
    return (
      <>
        <button type="button" onClick={() => setEditor(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-4 text-sm text-muted hover:border-lime-400/60 hover:text-fg">
          <Plus size={15} aria-hidden /> Add links
        </button>
        {editor && editorPanel}
      </>
    );
  }

  return (
    <>
      <span className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line px-2">
        {isOwner && (
          <button type="button" onClick={() => setEditor(true)} aria-label="Add links"
            className="grid h-8 w-8 place-items-center rounded-full text-muted hover:text-lime-400"><Plus size={15} aria-hidden /></button>
        )}
        {shown.map((l) => (
          <a key={l.platform} href={l.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={PLATFORM_LABEL[l.platform]}
            className="grid h-8 w-8 place-items-center rounded-full border border-line text-xs font-bold hover:border-lime-400/60 hover:text-lime-400">
            {letter(l.platform)}
          </a>
        ))}
        {links.length > 3 && <span aria-hidden className="px-1 text-xs text-muted">…</span>}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Show all links"
          className="grid h-8 w-8 place-items-center rounded-full text-muted hover:text-fg"><ChevronDown size={15} aria-hidden /></button>
      </span>

      {open && (
        <div className="mt-2 w-full max-w-xs rounded-xl border border-line bg-ink-900 p-2">
          <ul className="grid gap-1">
            {links.map((l) => (
              <li key={l.platform}>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow"
                  className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm hover:bg-ink-850">
                  <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full border border-line text-xs font-bold">{letter(l.platform)}</span>
                  {PLATFORM_LABEL[l.platform]}
                </a>
              </li>
            ))}
          </ul>
          {isOwner && (
            <button type="button" onClick={() => { setOpen(false); setEditor(true); }}
              className="mt-1 min-h-11 w-full rounded-lg border border-line text-sm text-muted hover:text-fg">Edit links</button>
          )}
        </div>
      )}

      {editor && editorPanel}
    </>
  );
}
