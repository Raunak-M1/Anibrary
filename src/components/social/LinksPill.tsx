"use client";

import { useState } from "react";
import { ChevronDown, Eye, EyeOff, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { api, msg } from "@/lib/client/api";
import { PLATFORMS, PLATFORM_LABEL, type Platform } from "@/lib/social";

export interface ProfileLink { platform: Platform; url: string; hidden?: boolean }

/**
 * "Also find me": the first three icons in the pill, then a dropdown with every link.
 * The owner can add, remove, reorder and hide the whole section. Links always open in a new
 * tab with rel="noopener noreferrer nofollow".
 */
export function LinksPill({ links, isOwner }: { links: ProfileLink[]; isOwner: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState(false);
  const [platform, setPlatform] = useState<Platform>("instagram");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A viewer never receives hidden rows; the owner does, so they are filtered here for the pill.
  const sectionHidden = links.length > 0 && links.every((l) => l.hidden === true);
  const visible = isOwner ? links : links.filter((l) => !l.hidden);
  const shown = visible.slice(0, 3);
  const letter = (p: Platform) => PLATFORM_LABEL[p].charAt(0);
  const used = new Set(links.map((l) => l.platform));
  const free = PLATFORMS.filter((p) => !used.has(p));

  async function run(body: Record<string, unknown>) {
    setBusy(true); setError(null);
    const r = await api("/api/social/links", "POST", body);
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return false; }
    router.refresh();
    return true;
  }

  async function save() {
    if (await run({ action: "save", platform, url: url.trim() })) {
      setUrl("");
      setEditor(false);
    }
  }

  async function move(index: number, dir: -1 | 1) {
    const next = index + dir;
    if (next < 0 || next >= links.length) return;
    const order = links.map((l) => l.platform);
    const a = order[index]!;
    const b = order[next]!;
    order[index] = b;
    order[next] = a;
    await run({ action: "reorder", order });
  }

  const editorPanel = (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/70" onClick={() => setEditor(false)} />
      <div role="dialog" aria-modal="true" aria-label="Also find me"
        className="relative w-full max-w-md rounded-t-2xl border border-line bg-ink-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">Also find me</h2>
          <button type="button" onClick={() => setEditor(false)} aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-ink-850"><X size={18} aria-hidden /></button>
        </div>

        {free.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-3 text-xs text-muted">
            You already have a link for every platform. Remove one to add another.
          </p>
        ) : (
          <>
            <label htmlFor="lk-platform" className="text-sm font-medium">Platform</label>
            <select id="lk-platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-ink-850 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400">
              {free.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
            </select>

            <label htmlFor="lk-url" className="mt-3 block text-sm font-medium">Link</label>
            <input id="lk-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://"
              autoCapitalize="none" spellCheck={false} maxLength={300}
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-ink-850 px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400" />
            <p className="mt-1 text-xs text-muted">Must be an https link on that platform&rsquo;s own domain.</p>

            <button type="button" onClick={save} disabled={busy || url.trim().length === 0}
              className="mt-4 min-h-11 w-full rounded-xl bg-lime-400 text-sm font-bold text-[#0a0f02] disabled:opacity-50">Save link</button>
          </>
        )}

        {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}

        {links.length > 0 && (
          <>
            <ul className="mt-4 grid gap-1 border-t border-line pt-3">
              {links.map((l, i) => (
                <li key={l.platform} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {PLATFORM_LABEL[l.platform]}
                    {i < 3 && <span className="ml-1 text-xs text-lime-300">in pill</span>}
                  </span>
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${PLATFORM_LABEL[l.platform]} up`}
                    className="grid h-9 w-9 place-items-center rounded-md border border-line text-muted hover:border-lime-400/60 disabled:opacity-30">↑</button>
                  <button type="button" disabled={busy || i === links.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${PLATFORM_LABEL[l.platform]} down`}
                    className="grid h-9 w-9 place-items-center rounded-md border border-line text-muted hover:border-lime-400/60 disabled:opacity-30">↓</button>
                  <button type="button" disabled={busy} onClick={() => run({ action: "remove", platform: l.platform })}
                    className="shrink-0 px-1 text-xs text-danger disabled:opacity-50">Remove</button>
                </li>
              ))}
            </ul>

            <button type="button" disabled={busy} onClick={() => run({ action: "hide", hidden: !sectionHidden })}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm text-muted hover:text-fg disabled:opacity-50">
              {sectionHidden ? <><Eye size={15} aria-hidden /> Show this section on my profile</> : <><EyeOff size={15} aria-hidden /> Hide this section from others</>}
            </button>
          </>
        )}
      </div>
    </div>
  );

  if (visible.length === 0) {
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
            className={`grid h-8 w-8 place-items-center rounded-full border border-line text-xs font-bold hover:border-lime-400/60 hover:text-lime-400 ${l.hidden ? "opacity-40" : ""}`}>
            {letter(l.platform)}
          </a>
        ))}
        {visible.length > 3 && <span aria-hidden className="px-1 text-xs text-muted">…</span>}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Show all links"
          className="grid h-8 w-8 place-items-center rounded-full text-muted hover:text-fg"><ChevronDown size={15} aria-hidden /></button>
      </span>

      {open && (
        <div className="mt-2 w-full max-w-xs rounded-xl border border-line bg-ink-900 p-2">
          {isOwner && sectionHidden && <p className="px-3 pb-1 text-xs text-muted">Hidden from everyone but you.</p>}
          <ul className="grid gap-1">
            {visible.map((l) => (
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