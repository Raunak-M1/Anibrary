"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, inputCls, primaryBtn } from "@/components/auth/ui";

export interface Prefs {
  rememberServer: boolean; rememberLanguage: boolean; defaultAudioLanguageId: number | null; defaultSubtitleLanguageId: number | null; defaultQuality: number | null;
  autoNext: boolean; skipIntro: boolean; skipOutro: boolean; playbackSpeed: number; timezone: string; notifyCommunity: boolean;
}
const QUALITIES = [360, 480, 720, 1080, 1440, 2160];
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span><span className="block text-sm font-medium">{label}</span>{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-lime-400" />
    </label>
  );
}

export function PreferencesForm({ initial, languages, timezones }: { initial: Prefs; languages: { id: number; name: string }[]; timezones: string[] }) {
  const router = useRouter();
  const [p, setP] = useState<Prefs>(initial);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => { setP((x) => ({ ...x, [k]: v })); setSt(null); };

  async function save() {
    setBusy(true); setSt(null);
    const r = await api("/api/account/preferences", "PATCH", p);
    setBusy(false);
    setSt({ ok: r.ok, text: r.ok ? "Preferences saved." : msg(r) });
    if (r.ok) router.refresh();
  }
  const sel = `${inputCls} h-10`;
  return (
    <div className="grid gap-6">
      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">Player</h2>
        <div className="divide-y divide-line">
          <Toggle label="Remember my last server" hint="Reopen episodes on the server you used most recently, when it’s available." checked={p.rememberServer} onChange={(v) => set("rememberServer", v)} />
          <Toggle label="Remember my last language" hint="Reuse your last audio / subtitle choice. Turning this off clears what’s stored." checked={p.rememberLanguage} onChange={(v) => set("rememberLanguage", v)} />
          <Toggle label="Auto-play next episode" checked={p.autoNext} onChange={(v) => set("autoNext", v)} />
          <Toggle label="Skip intros" hint="Only works where an intro timestamp has been published." checked={p.skipIntro} onChange={(v) => set("skipIntro", v)} />
          <Toggle label="Skip outros" hint="Only works where an outro timestamp has been published." checked={p.skipOutro} onChange={(v) => set("skipOutro", v)} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Default audio language
            <select className={sel} value={p.defaultAudioLanguageId ?? ""} onChange={(e) => set("defaultAudioLanguageId", e.target.value ? Number(e.target.value) : null)}>
              <option value="">No preference</option>{languages.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select></label>
          <label className="grid gap-1 text-sm">Default subtitle language
            <select className={sel} value={p.defaultSubtitleLanguageId ?? ""} onChange={(e) => set("defaultSubtitleLanguageId", e.target.value ? Number(e.target.value) : null)}>
              <option value="">No preference</option>{languages.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select></label>
          <label className="grid gap-1 text-sm">Preferred quality
            <select className={sel} value={p.defaultQuality ?? ""} onChange={(e) => set("defaultQuality", e.target.value ? Number(e.target.value) : null)}>
              <option value="">Automatic</option>{QUALITIES.map((q) => <option key={q} value={q}>{q}p</option>)}
            </select></label>
          <label className="grid gap-1 text-sm">Playback speed
            <select className={sel} value={p.playbackSpeed} onChange={(e) => set("playbackSpeed", Number(e.target.value))}>
              {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
            </select></label>
        </div>
        <p className="mt-2 text-xs text-muted">Preferred quality is a hint — if a source doesn’t offer it, the closest available quality is used.</p>
      </section>

      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">Region</h2>
        <label className="mt-3 grid gap-1 text-sm">Timezone (used for the airing schedule)
          <select className={sel} value={p.timezone} onChange={(e) => set("timezone", e.target.value)}>
            {(timezones.includes(p.timezone) ? timezones : [p.timezone, ...timezones]).map((t) => <option key={t} value={t}>{t}</option>)}
          </select></label>
      </section>

      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}
      <button onClick={save} disabled={busy} className={`${primaryBtn} w-full sm:w-fit`}>{busy && <Spinner />} Save preferences</button>
    </div>
  );
}
