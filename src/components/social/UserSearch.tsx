"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { shortCount } from "@/lib/social";

interface Result { username: string; displayName: string; avatarUrl: string | null; followers: number }

/** Find Users Profiles. Debounced and cancellable, so typing never queues requests. */
export function UserSearch() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults(null); setError(null); return; }
    const ctrl = new AbortController();
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const d = (await res.json()) as { results?: Result[]; message?: string };
        if (!res.ok) { setError(d.message ?? "Search is unavailable."); setResults([]); }
        else { setError(null); setResults(d.results ?? []); }
      } catch { if (!ctrl.signal.aborted) setError("Search failed. Check your connection."); }
      finally { if (!ctrl.signal.aborted) setBusy(false); }
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); setBusy(false); };
  }, [q]);

  return (
    <div className="grid gap-4">
      <div className="relative">
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <label className="sr-only" htmlFor="us">Search users</label>
        <input id="us" value={q} onChange={(e) => setQ(e.target.value)} autoFocus maxLength={30}
          placeholder="Search Users…" autoCapitalize="none" spellCheck={false}
          className="min-h-12 w-full rounded-xl border border-line bg-ink-850 pl-10 pr-3 text-sm placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400" />
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {busy && results === null && <div className="grid gap-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 w-full" />)}</div>}

      {results !== null && results.length === 0 && !error && (
        <p className="rounded-xl border border-dashed border-line p-5 text-sm text-muted">No one found. Try a different name.</p>
      )}

      {results !== null && results.length > 0 && (
        <ul className="grid gap-2" aria-live="polite">
          {results.map((r) => (
            <li key={r.username}>
              <Link href={`/profile/${r.username}`} className="flex min-h-16 items-center gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3 hover:border-lime-400/60">
                <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-line bg-ink-800">
                  {r.avatarUrl ? <Image src={r.avatarUrl} alt="" fill sizes="40px" className="object-cover" />
                    : <span className="grid h-full w-full place-items-center text-sm font-bold text-muted">{r.displayName.charAt(0).toUpperCase()}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.displayName}</span>
                  <span className="block truncate text-xs text-muted">@{r.username} · {shortCount(r.followers)} followers</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
