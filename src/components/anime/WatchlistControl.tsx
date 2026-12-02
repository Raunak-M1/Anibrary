"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookmarkPlus, Check, LogIn } from "lucide-react";
import { api, msg } from "@/lib/client/api";
import { WATCH_STATUSES } from "@/lib/validation";

const LABEL: Record<string, string> = { watching: "Watching", completed: "Completed", planning: "Planning", dropped: "Dropped" };

/** "Add to Watchlist": signed-in users change the list; guests get a contextual sign-in prompt (no popup, no redirect). */
export function WatchlistControl({ animeId, current, signedIn, next }: { animeId: string; current: string | null; signedIn: boolean; next: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(false);

  async function set(next: string | null) {
    setBusy(true); setError(null);
    const r = next ? await api("/api/library", "POST", { animeId, status: next }) : await api("/api/library", "DELETE", { animeId });
    setBusy(false);
    if (r.ok) { setStatus(next); router.refresh(); } else setError(msg(r));
  }

  if (!signedIn) {
    return (
      <div className="grid gap-2">
        <button type="button" onClick={() => setPrompt((p) => !p)} aria-expanded={prompt} className="inline-flex items-center gap-2 rounded-xl border border-line bg-ink-850/70 px-5 py-3 font-semibold hover:border-lime-400/60"><BookmarkPlus size={18} aria-hidden /> Add to Watchlist</button>
        {prompt && (
          <p role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-ink-850 p-3 text-sm text-muted">
            Sign in to keep a watchlist.
            <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex items-center gap-1 text-lime-400 hover:underline"><LogIn size={14} aria-hidden /> Sign in</Link>
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="wl">Watchlist status</label>
        <select id="wl" value={status ?? ""} disabled={busy} onChange={(e) => void set(e.target.value || null)}
          className="h-12 rounded-xl border border-line bg-ink-850/70 px-4 font-semibold focus:border-lime-400">
          <option value="">Add to Watchlist…</option>
          {WATCH_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
        </select>
        {status && <span className="inline-flex items-center gap-1 text-sm text-lime-300"><Check size={14} aria-hidden /> In your library</span>}
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
