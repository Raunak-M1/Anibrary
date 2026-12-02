"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, primaryBtn } from "@/components/auth/ui";

type Theme = "dark" | "light" | "system";
type Density = "comfortable" | "compact";
const THEMES: { v: Theme; label: string; hint: string }[] = [
  { v: "dark", label: "Dark", hint: "The default ANIBRARY look." },
  { v: "light", label: "Light", hint: "Light backgrounds with a deeper green accent." },
  { v: "system", label: "Match my device", hint: "Follows your device’s light or dark setting." },
];
const DENSITIES: { v: Density; label: string; hint: string }[] = [
  { v: "comfortable", label: "Comfortable", hint: "Default spacing and text size." },
  { v: "compact", label: "Compact", hint: "Slightly smaller text and spacing so more fits on screen." },
];

export function DisplayForm({ theme, density }: { theme: Theme; density: Density }) {
  const router = useRouter();
  const [t, setT] = useState(theme);
  const [d, setD] = useState(density);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setSt(null);
    const r = await api("/api/account/preferences", "PATCH", { theme: t, density: d });
    setBusy(false); setSt({ ok: r.ok, text: r.ok ? "Display settings saved." : msg(r) });
    if (r.ok) router.refresh();
  }
  const group = <T extends string>(name: string, legend: string, items: { v: T; label: string; hint: string }[], value: T, on: (v: T) => void) => (
    <fieldset className="rounded-2xl border border-line bg-ink-850 p-5">
      <legend className="px-1 font-bold">{legend}</legend>
      <div className="mt-2 grid gap-1">
        {items.map((o) => (
          <label key={o.v} className="flex cursor-pointer items-start gap-3 py-1.5 text-sm">
            <input type="radio" name={name} checked={value === o.v} onChange={() => { on(o.v); setSt(null); }} className="mt-0.5 h-4 w-4 accent-lime-400" />
            <span><span className="block font-medium">{o.label}</span><span className="block text-xs text-muted">{o.hint}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="grid gap-6">
      {group("theme", "Theme", THEMES, t, setT)}
      {group("density", "Density", DENSITIES, d, setD)}
      <p className="text-xs text-muted">Saved to your account, so it follows you to other devices. Guests always see the dark theme.</p>
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button onClick={save} disabled={busy} className={`${primaryBtn} w-full sm:w-fit`}>{busy && <Spinner />} Save display settings</button>
    </div>
  );
}
