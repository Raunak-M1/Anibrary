"use client";

import { useRef } from "react";

/** Six separate code boxes: auto-advance, backspace goes back, paste fills all. */
export function CodeBoxes({
  value,
  onChange,
  disabled = false,
  autoFocus = true,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  function setAt(i: number, d: string) {
    const next = digits.slice();
    next[i] = d;
    onChange(next.join("").slice(0, 6));
  }

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="6-digit code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          value={d}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={1}
          aria-label={`Digit ${i + 1}`}
          onChange={(e) => {
            const only = e.target.value.replace(/\D/g, "");
            if (!only) { setAt(i, ""); return; }
            if (only.length > 1) {
              onChange((value.slice(0, i) + only).replace(/\D/g, "").slice(0, 6));
              refs.current[Math.min(i + only.length, 5)]?.focus();
              return;
            }
            setAt(i, only);
            if (i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) {
              e.preventDefault();
              setAt(i - 1, "");
              refs.current[i - 1]?.focus();
            }
            if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); refs.current[i - 1]?.focus(); }
            if (e.key === "ArrowRight" && i < 5) { e.preventDefault(); refs.current[i + 1]?.focus(); }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (!text) return;
            onChange(text);
            refs.current[Math.min(text.length, 5)]?.focus();
          }}
          className="h-14 w-full min-w-0 rounded-xl border border-line bg-ink-850 text-center text-xl font-bold tabular-nums focus-visible:border-lime-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 disabled:opacity-50"
        />
      ))}
    </div>
  );
}
