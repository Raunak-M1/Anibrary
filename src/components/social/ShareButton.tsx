"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";

/** Icon-only share. Uses the Web Share API when the device has it, otherwise copies the link. */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) { await navigator.share({ title, url }).catch(() => {}); return; }
    await navigator.clipboard.writeText(url).catch(() => {});
    setNote("Link copied");
    setTimeout(() => setNote(null), 2000);
  }

  return (
    <span className="relative">
      <button type="button" onClick={share} aria-label={`Share ${title}`}
        className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted hover:border-lime-400/60 hover:text-fg">
        <Share2 size={18} aria-hidden />
      </button>
      {note && <span role="status" className="absolute -top-8 right-0 whitespace-nowrap rounded-lg border border-line bg-ink-850 px-2 py-1 text-xs">{note}</span>}
    </span>
  );
}
