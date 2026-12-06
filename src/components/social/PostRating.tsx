"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Star } from "lucide-react";
import { api, msg } from "@/lib/client/api";

/** Members rate a post 1-10. You cannot rate your own post, so the control is read-only there. */
export function PostRating({ postId, average, ratingCount, mine, canRate, next }: {
  postId: string; average: number | null; ratingCount: number; mine: number | null; canRate: boolean; next: string;
}) {
  const router = useRouter();
  const [score, setScore] = useState<number | null>(mine);
  const [avg, setAvg] = useState<number | null>(average);
  const [count, setCount] = useState(ratingCount);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(v: number | null) {
    setBusy(true); setError(null);
    const r = await api<{ average: number | null; ratingCount: number }>("/api/social/rating", "POST", { postId, score: v });
    setBusy(false);
    if (!r.ok) {
      if (r.status === 401) { router.push(`/login?next=${encodeURIComponent(next)}`); return; }
      setError(msg(r)); return;
    }
    setScore(v); setAvg(r.data.average); setCount(r.data.ratingCount); setOpen(false);
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <Star size={16} className="text-lime-400" aria-hidden />
          {count > 0 ? <><strong>{avg?.toFixed(1)}</strong><span className="text-muted">/10 · {count} rating{count === 1 ? "" : "s"}</span></> : <span className="text-muted">No ratings yet</span>}
        </span>
        {canRate && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
            className="rounded-full border border-line px-3 py-1 text-xs hover:border-lime-400/60">
            {score ? `Your rating: ${score}` : "Rate this post"}
          </button>
        )}
      </div>

      {open && canRate && (
        <div className="grid gap-2 rounded-xl border border-line bg-ink-850 p-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Choose a score from 1 to 10">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((v) => (
              <button key={v} type="button" disabled={busy} onClick={() => send(v)} aria-pressed={score === v}
                className={`h-10 w-10 rounded-lg border text-sm font-semibold disabled:opacity-50 ${
                  score === v ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-line text-muted hover:text-fg"}`}>
                {v}
              </button>
            ))}
          </div>
          {score !== null && (
            <button type="button" disabled={busy} onClick={() => send(null)} className="justify-self-start text-xs text-danger">Clear my rating</button>
          )}
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}
