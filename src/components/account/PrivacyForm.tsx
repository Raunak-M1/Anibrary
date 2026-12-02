"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, primaryBtn } from "@/components/auth/ui";

type Vis = "public" | "members" | "private";
const OPTIONS: { v: Vis; label: string }[] = [
  { v: "public", label: "Everyone (including guests)" },
  { v: "members", label: "Signed-in members only" },
  { v: "private", label: "Only me" },
];

export function PrivacyForm({ profile, watchlist, activity }: { profile: Vis; watchlist: Vis; activity: Vis }) {
  const router = useRouter();
  const [p, setP] = useState(profile);
  const [w, setW] = useState(watchlist);
  const [a, setA] = useState(activity);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setSt(null);
    const r = await api("/api/account/profile", "PATCH", { profileVisibility: p, watchlistVisibility: w, activityVisibility: a });
    setBusy(false); setSt({ ok: r.ok, text: r.ok ? "Privacy settings saved." : msg(r) });
    if (r.ok) router.refresh();
  }
  const group = (name: string, legend: string, value: Vis, on: (v: Vis) => void) => (
    <fieldset className="rounded-2xl border border-line bg-ink-850 p-5">
      <legend className="px-1 font-bold">{legend}</legend>
      <div className="mt-2 grid gap-1">
        {OPTIONS.map((o) => (
          <label key={o.v} className="flex cursor-pointer items-center gap-3 py-1.5 text-sm">
            <input type="radio" name={name} checked={value === o.v} onChange={() => { on(o.v); setSt(null); }} className="h-4 w-4 accent-lime-400" /> {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <div className="grid gap-6">
      {group("pv", "Who can see my profile", p, setP)}
      {group("wv", "Who can see my watchlist", w, setW)}
      {group("av", "Who can see what I’ve recently watched", a, setA)}
      <p className="text-xs text-muted">These are enforced by the database, not just hidden in the interface. A private profile appears as “not found” to everyone else.</p>
      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button onClick={save} disabled={busy} className={`${primaryBtn} w-full sm:w-fit`}>{busy && <Spinner />} Save privacy settings</button>
    </div>
  );
}
