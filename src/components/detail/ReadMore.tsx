"use client";

import { useState } from "react";

/** Long description, faded after a few lines with a "Read More" toggle. */
export function ReadMore({ text, className = "" }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 260;
  return (
    <div className={className}>
      <div className="relative">
        <p className={`whitespace-pre-line leading-relaxed text-fg/85 ${!open && long ? "line-clamp-4" : ""}`}>{text}</p>
        {!open && long && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-ink-950 to-transparent" aria-hidden />}
      </div>
      {long && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-1 text-base font-bold text-fg transition hover:text-lime-300">
          {open ? "Show less" : "Read More"}
        </button>
      )}
    </div>
  );
}
