"use client";

import { useEffect, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";

/** Filters sit inline on large screens and in a slide-over drawer on phones and tablets. The form inside is a normal GET form. */
export function FilterPanel({ count, children }: { count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [open]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg border border-line px-4 text-sm hover:border-lime-400/60 lg:hidden">
        <SlidersHorizontal size={16} aria-hidden /> Filters{count > 0 && <span className="rounded-full bg-lime-400 px-1.5 text-xs font-bold text-on-accent">{count}</span>}
      </button>
      {open && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <div role={open ? "dialog" : undefined} aria-modal={open ? true : undefined} aria-label="Filters"
        className={open ? "fixed inset-y-0 right-0 z-50 w-[min(24rem,100vw)] overflow-y-auto border-l border-line bg-ink-900 p-4 lg:static lg:z-auto lg:w-auto lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0" : "hidden lg:block"}>
        {open && <div className="mb-3 flex items-center justify-between lg:hidden"><h2 className="font-semibold">Filters</h2><button type="button" aria-label="Close filters" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-line"><X size={16} /></button></div>}
        {children}
      </div>
    </>
  );
}
