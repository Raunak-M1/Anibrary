"use client";

import { SaveToSheet } from "./SaveToSheet";

/** The "+" on a poster card. Saving is handled by the Save-to sheet. */
export function CardWatchlistButton({ animeId, title }: { animeId: string; title: string }) {
  return (
    <div className="absolute right-2 top-2 z-10" title={`Save ${title}`}>
      <SaveToSheet animeId={animeId} next="/search" />
    </div>
  );
}
