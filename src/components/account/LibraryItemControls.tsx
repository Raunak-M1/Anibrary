"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Heart, Trash2 } from "lucide-react";
import { api, msg, type ApiResult } from "@/lib/client/api";
import { WATCH_STATUSES } from "@/lib/validation";

const LABEL: Record<string, string> = { watching: "Watching", completed: "Completed", planning: "Planning", dropped: "Dropped" };

export function LibraryItemControls({ animeId, status, isFavourite }: { animeId: string; status: string; isFavourite: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<ApiResult>) {
    setBusy(true); setError(null);
    const r = await fn();
    setBusy(false);
    if (r.ok) router.refresh(); else setError(msg(r));
  }

  return (
    <div className="mt-2 grid gap-1.5">
      <div className="flex items-center gap-1.5">
        <label className="sr-only" htmlFor={`st-${animeId}`}>Move to</label>
        <select id={`st-${animeId}`} value={status} disabled={busy} onChange={(e) => run(() => api("/api/library", "POST", { animeId, status: e.target.value }))}
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-ink-900 px-1.5 text-xs focus:border-lime-400">
          {WATCH_STATUSES.map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
        </select>
        <button type="button" disabled={busy} aria-pressed={isFavourite} aria-label={isFavourite ? "Remove from favourites" : "Add to favourites"}
          onClick={() => run(() => api("/api/library", "POST", { animeId, status, isFavourite: !isFavourite }))}
          className="grid h-8 w-8 place-items-center rounded-md border border-line hover:border-lime-400/60"><Heart size={14} className={isFavourite ? "fill-lime-400 text-lime-400" : "text-muted"} /></button>
        <button type="button" disabled={busy} aria-label="Remove from library" onClick={() => { if (confirm("Remove this anime from your library?")) void run(() => api("/api/library", "DELETE", { animeId })); }}
          className="grid h-8 w-8 place-items-center rounded-md border border-line text-muted hover:border-danger/60 hover:text-danger"><Trash2 size={14} /></button>
      </div>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
