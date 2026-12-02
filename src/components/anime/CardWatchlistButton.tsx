"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { api } from "@/lib/client/api";

/** One-tap "Plan to watch" on a card. Guests are sent to sign in and come back to the page they were on. */
export function CardWatchlistButton({ animeId, title }: { animeId: string; title: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "saved" | "error">("idle");
  async function add(e: React.MouseEvent) {
    e.preventDefault(); e.stopPropagation();
    if (state === "busy" || state === "saved") return;
    setState("busy");
    const r = await api("/api/library", "POST", { animeId, status: "planning", onlyIfMissing: true });
    if (r.status === 401) { router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
    setState(r.ok ? "saved" : "error");
    if (r.ok) router.refresh();
  }
  const label = state === "saved" ? `${title} is in your watchlist` : state === "error" ? `Could not add ${title}. Try again` : `Add ${title} to watchlist`;
  return (
    <button type="button" onClick={add} aria-label={label} title={label} disabled={state === "busy"}
      className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full border bg-ink-950/80 backdrop-blur transition hover:border-lime-400 disabled:opacity-60 ${state === "saved" ? "border-lime-400 text-lime-400" : state === "error" ? "border-danger text-danger" : "border-line"}`}>
      {state === "saved" ? <BookmarkCheck size={15} aria-hidden /> : <BookmarkPlus size={15} aria-hidden />}
    </button>
  );
}
