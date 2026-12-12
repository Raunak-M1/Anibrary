"use client";

import { useId, useState, type ReactNode } from "react";

export interface DetailTab { key: string; label: string; count?: number; content: ReactNode }

/** Accessible tab strip (Overview / Episodes / Related / …). All panels are server-rendered; this only switches visibility. */
export function DetailTabs({ tabs }: { tabs: DetailTab[] }) {
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  const uid = useId();
  const idx = tabs.findIndex((t) => t.key === active);

  function onKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const n = (idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setActive(tabs[n]!.key);
    document.getElementById(`${uid}-tab-${tabs[n]!.key}`)?.focus();
  }

  return (
    <div className="panel overflow-hidden">
      <div role="tablist" aria-label="Anime details" onKeyDown={onKey} className="flex overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <button key={t.key} id={`${uid}-tab-${t.key}`} role="tab" type="button" aria-selected={on} aria-controls={`${uid}-panel-${t.key}`} tabIndex={on ? 0 : -1}
              onClick={() => setActive(t.key)}
              className={`relative min-w-[7.5rem] flex-1 whitespace-nowrap px-4 py-3.5 text-sm font-bold transition ${on ? "text-lime-400" : "text-muted hover:text-fg"}`}>
              {t.label}{t.count != null && t.count > 0 && <span className="ml-1.5 text-xs font-semibold opacity-70">{t.count}</span>}
              <span className={`absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-lime-400 transition ${on ? "opacity-100" : "opacity-0"}`} aria-hidden />
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.key} id={`${uid}-panel-${t.key}`} role="tabpanel" aria-labelledby={`${uid}-tab-${t.key}`} hidden={t.key !== active} className="p-5 sm:p-7">
          {t.content}
        </div>
      ))}
    </div>
  );
}
