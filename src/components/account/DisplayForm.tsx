"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, primaryBtn } from "@/components/auth/ui";

type Density = "comfortable" | "compact";
const DENSITIES: { v: Density; label: string; hint: string }[] = [
  { v: "comfortable", label: "Comfortable", hint: "Default spacing and text size." },
  { v: "compact", label: "Compact", hint: "Slightly smaller text and spacing so more fits on screen." },
];

export function DisplayForm({ density }: { density: Density }) {
  const router = useRouter();
  const [d, setD] = useState(density);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setSt(null);
    const r = await api("/api/account/preferences", "PATCH", { density: d });
    setBusy(false); setSt({ ok: r.ok, text: r.ok ? "Display settings saved." : msg(r) });
    if (r.ok) router.refresh();
  }
  return (
    <div className="grid gap-6">
      <fieldset className="rounded-2xl border border-line bg-ink-850 p-5">
        <legend className="px-1 font-bold">Density</legend>
        <div className="mt-2 grid gap-1">
          {DENSITIES.map((o) => (
            <label key={o.v} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-sm">
              <input type="radio" name="density" checked={d === o.v} onChange={() => { setD(o.v); setSt(null); }} className="mt-0.5 h-4 w-4 accent-lime-400" />
              <span><span className="block font-medium">{o.label}</span><span className="block text-xs text-muted">{o.hint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs text-muted">ANIBRARY always uses the dark theme. Density is saved to your account, so it follows you to other devices.</p>
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button onClick={save} disabled={busy} className={`${primaryBtn} w-full sm:w-fit`}>{busy && <Spinner />} Save display settings</button>
    </div>
  );
}
