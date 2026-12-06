"use client";

import Link from "next/link";
import { useState } from "react";
import { BookmarkPlus, Check, LogIn } from "lucide-react";
import { SaveToSheet } from "./SaveToSheet";

const LABEL: Record<string, string> = { watching: "Watching", watched: "Watched" };

/**
 * Save-to control on an anime page. The watch status beside it is automatic
 * (the 120-second rule), so it is shown and never chosen.
 */
export function WatchlistControl({ animeId, current, signedIn, next }: { animeId: string; current: string | null; signedIn: boolean; next: string }) {
  const [prompt, setPrompt] = useState(false);

  if (!signedIn) {
    return (
      <div className="grid gap-2">
        <button type="button" onClick={() => setPrompt((p) => !p)} aria-expanded={prompt}
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-line bg-ink-850/70 px-5 font-semibold hover:border-lime-400/60">
          <BookmarkPlus size={18} aria-hidden /> Save to…
        </button>
        {prompt && (
          <p role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-ink-850 p-3 text-sm text-muted">
            Sign in to build your library.
            <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex items-center gap-1 text-lime-400 hover:underline">
              <LogIn size={14} aria-hidden /> Sign in
            </Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <SaveToSheet animeId={animeId} next={next} variant="button" />
      {current && (
        <span className={`inline-flex items-center gap-1 text-sm ${current === "watched" ? "text-lime-300" : "text-muted"}`}>
          <Check size={14} aria-hidden /> {LABEL[current] ?? current}
        </span>
      )}
    </div>
  );
}
