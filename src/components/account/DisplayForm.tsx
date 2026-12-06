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
  const [d, setD] = useState<Density>(density);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setSt(null);
    const r = await api("/api/account/preferences", "PATCH", { density: d });
    setBusy(false);
    setSt({ ok: r.ok, text: msg(r) });
    if (r.ok) router.refresh();
  }

  return (
    <section className="grid gap-5 rounded-2xl border border-line bg-ink-850 p-5">
      <div>
        <h2 className="text-lg font-bold">Display</h2>
        <p className="mt-1 text-sm text-muted">ANIBRARY is dark-only. You can still choose how spacious the app feels.</p>
      </div>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold">Density</legend>
        {DENSITIES.map((x) => (
          <label key={x.v} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${d === x.v ? "border-lime-400 bg-lime-400/10" : "border-line bg-ink-900"}`}>
            <input type="radio" name="density" value={x.v} checked={d === x.v} onChange={() => setD(x.v)} className="mt-1 accent-lime-400" />
            <span>
              <span className="block text-sm font-semibold">{x.label}</span>
              <span className="block text-xs text-muted">{x.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}

      <button onClick={save} disabled={busy} className={primaryBtn}>
        {busy && <Spinner />}
        Save display
      </button>
    </section>
  );
}