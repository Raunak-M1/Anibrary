"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, ChevronLeft, ChevronRight, Flag, LogIn, SkipForward } from "lucide-react";
import type { PlaybackData } from "@/lib/player/data";
import { KEYS, readLocal, saveLocalProgress, writeLocal, type LocalProgressMap } from "@/lib/player/local";
import {
  effectiveSkips, nextEpisode, progressUpdate, resolvePlayback, resumePosition,
  type ElsewhereOption, type LanguageOption, type Preferences,
} from "@/lib/player/selection";
import { WatchTogetherButton } from "@/components/rooms/RoomButtons";
import { VideoPlayer } from "./VideoPlayer";

const COUNTDOWN_SECONDS = 5;
const JSON_HEADERS = { "Content-Type": "application/json" };

interface Settings { autoNext: boolean; skipIntro: boolean; skipOutro: boolean; playbackSpeed: number }

function LoginPrompt({ feature, next }: { feature: string; next: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink-850 p-3 text-sm">
      <p className="text-muted">Sign in to {feature}. Everything else works without an account.</p>
      <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex items-center gap-2 rounded-lg bg-lime-400 px-3 py-1.5 font-semibold text-on-accent hover:bg-lime-300"><LogIn size={14} aria-hidden /> Sign in</Link>
    </div>
  );
}

function OptionRow<T>({ label, items, isActive, onPick, text }: { label: string; items: T[]; isActive: (t: T) => boolean; onPick: (t: T) => void; text: (t: T) => string }) {
  if (items.length === 0) return null; // never render an empty selector
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="w-20 shrink-0 text-xs font-bold uppercase tracking-widest text-muted">{label}</span>
      {items.map((it, i) => {
        const on = isActive(it);
        return (
          <button key={i} type="button" aria-pressed={on} onClick={() => onPick(it)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${on ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-line bg-ink-850 text-fg hover:border-lime-400/50"}`}>
            {text(it)}
          </button>
        );
      })}
    </div>
  );
}

function ReportIssue({ signedIn, sourceId, next }: { signedIn: boolean; sourceId: string; next: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (reason.trim().length < 3) { setState("error"); setMsg("Please describe the problem (at least 3 characters)."); return; }
    setState("sending");
    try {
      const r = await fetch("/api/player/report", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ sourceId, reason }) });
      const d = (await r.json().catch(() => ({}))) as { message?: string };
      if (r.ok) { setState("done"); setMsg(d.message ?? "Thanks."); setReason(""); }
      else { setState("error"); setMsg(r.status === 401 ? "Please sign in again to report." : "Couldn’t send the report. Try again."); }
    } catch { setState("error"); setMsg("Network error. Try again."); }
  }

  return (
    <div>
      <button type="button" onClick={() => { setOpen((o) => !o); setState("idle"); }} aria-expanded={open} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:text-fg"><Flag size={14} aria-hidden /> Report playback issue</button>
      {open && (
        <div className="mt-2">
          {!signedIn ? <LoginPrompt feature="report a playback issue" next={next} /> : (
            <form onSubmit={submit} className="grid gap-2 rounded-xl border border-line bg-ink-850 p-3">
              <label className="grid gap-1 text-xs text-muted">What went wrong with this source?
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={3} className="rounded-lg border border-line bg-ink-900 p-2 text-sm text-fg focus:border-lime-400" />
              </label>
              <div className="flex items-center gap-3">
                <button disabled={state === "sending"} className="rounded-lg bg-lime-400 px-3 py-1.5 text-sm font-semibold text-on-accent hover:bg-lime-300 disabled:opacity-60">{state === "sending" ? "Sending…" : "Send report"}</button>
                {state !== "idle" && state !== "sending" && <p role="status" className={`text-sm ${state === "done" ? "text-lime-300" : "text-danger"}`}>{msg}</p>}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export function WatchClient({ data, autoPlay }: { data: PlaybackData; autoPlay: boolean }) {
  const router = useRouter();
  const { episode, anime, seasons } = data;
  const signedIn = data.viewer.signedIn;
  const here = `/watch/${episode.id}`;

  const [hydrated, setHydrated] = useState(signedIn); // guests: wait for localStorage before choosing a source
  const [prefs, setPrefs] = useState<Preferences>(data.prefs);
  const [explicit, setExplicit] = useState<{ serverId?: string; languageKey?: string }>({});
  const [settings, setSettings] = useState<Settings>({ autoNext: data.settings.autoNext, skipIntro: data.settings.skipIntro, skipOutro: data.settings.skipOutro, playbackSpeed: data.settings.playbackSpeed });
  const [progress, setProgress] = useState(data.progress);
  const [startAt, setStartAt] = useState(() => { const p = data.progress[episode.id]; return p ? resumePosition(p.positionSeconds, p.durationSeconds ?? episode.durationSeconds, p.completed) : 0; });
  const [seasonId, setSeasonId] = useState(episode.seasonId);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Guests: restore preferences, settings and progress from this browser.
  useEffect(() => {
    if (signedIn) return;
    const lp = readLocal<Preferences>(KEYS.prefs, {});
    const ls = readLocal<Partial<Settings>>(KEYS.settings, {});
    const map = readLocal<LocalProgressMap>(KEYS.progress, {});
    setPrefs(lp);
    setSettings((s) => ({ ...s, ...ls }));
    setProgress(Object.fromEntries(Object.entries(map).map(([id, v]) => [id, { positionSeconds: v.p, durationSeconds: v.d, completed: v.c }])));
    const mine = map[episode.id];
    if (mine) setStartAt(resumePosition(mine.p, mine.d ?? episode.durationSeconds, mine.c));
    setHydrated(true);
  }, [signedIn, episode.id, episode.durationSeconds]);

  const resolved = useMemo(
    () => resolvePlayback(data.servers, data.sources, data.languages, prefs, explicit),
    [data.servers, data.sources, data.languages, prefs, explicit],
  );
  const skips = useMemo(
    () => (resolved.source ? effectiveSkips({ introStart: episode.introStart, introEnd: episode.introEnd, outroStart: episode.outroStart, outroEnd: episode.outroEnd, duration: episode.durationSeconds }, resolved.source) : { intro: null, outro: null }),
    [resolved.source, episode],
  );

  // ───────── persistence ─────────
  const putPrefs = useCallback(async (body: Record<string, unknown>) => {
    try {
      const r = await fetch("/api/player/preferences", { method: "PUT", headers: JSON_HEADERS, body: JSON.stringify(body), keepalive: true });
      if (!r.ok) setSaveNote("Couldn’t save that preference to your account.");
    } catch { setSaveNote("Couldn’t save that preference (offline?)."); }
  }, []);

  const savePrefs = useCallback((next: Preferences) => {
    setPrefs(next);
    if (signedIn) void putPrefs({ serverId: next.serverId ?? null, audioLanguageId: next.audioLanguageId ?? null, audioKind: next.audioKind ?? null, subtitleLanguageId: next.subtitleLanguageId ?? null });
    else writeLocal(KEYS.prefs, next);
  }, [signedIn, putPrefs]);

  const saveSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      if (!signedIn) writeLocal(KEYS.settings, next);
      return next;
    });
    if (signedIn) void putPrefs(patch);
  }, [signedIn, putPrefs]);

  const langPrefs = (l: LanguageOption | null): Partial<Preferences> =>
    l ? { audioLanguageId: l.audioLanguageId, audioKind: l.audioKind, subtitleLanguageId: l.subtitleLanguageId } : {};

  const chooseServer = (serverId: string) => {
    if (serverId === resolved.server?.id) return;
    setExplicit({ serverId }); // changing server re-resolves the language (kept if the new server has it)
    savePrefs({ ...prefs, ...langPrefs(resolved.language), serverId });
  };
  const chooseElsewhere = (e: ElsewhereOption) => {
    setExplicit({ serverId: e.serverId, languageKey: e.option.key }); // separate streams: the language lives on another server, so switch both
    savePrefs({ ...prefs, ...langPrefs(e.option), serverId: e.serverId });
  };
  const chooseLanguage = (opt: LanguageOption) => {
    setExplicit((e) => ({ ...e, languageKey: opt.key }));
    savePrefs({ ...prefs, ...langPrefs(opt), serverId: resolved.server?.id ?? prefs.serverId ?? null });
  };

  const onProgress = useCallback((position: number, duration: number) => {
    const u = progressUpdate(position, duration);
    if (!u) return; // only real playback data is ever recorded
    setProgress((m) => ({ ...m, [episode.id]: { positionSeconds: u.position, durationSeconds: u.duration, completed: u.completed || m[episode.id]?.completed === true } }));
    if (signedIn) {
      void fetch("/api/player/progress", { method: "POST", headers: JSON_HEADERS, keepalive: true, body: JSON.stringify({ episodeId: episode.id, position, duration }) }).catch(() => undefined);
    } else {
      saveLocalProgress(readLocal<LocalProgressMap>(KEYS.progress, {}), episode.id, { p: u.position, d: u.duration, c: u.completed });
    }
  }, [signedIn, episode.id]);

  // ───────── episode navigation ─────────
  const currentSeason = seasons.find((s) => s.id === episode.seasonId);
  const seasonIdx = seasons.findIndex((s) => s.id === episode.seasonId);
  const nextEp = useMemo(() => {
    const inSeason = currentSeason ? nextEpisode({ id: episode.id }, currentSeason.episodes) : null;
    if (inSeason) return inSeason;
    const nextSeason = seasons[seasonIdx + 1];
    return nextSeason?.episodes[0] ? { id: nextSeason.episodes[0].id, number: nextSeason.episodes[0].number } : null;
  }, [currentSeason, episode.id, seasons, seasonIdx]);
  const prevEp = useMemo(() => {
    if (!currentSeason) return null;
    const i = currentSeason.episodes.findIndex((e) => e.id === episode.id);
    if (i > 0) return currentSeason.episodes[i - 1]!;
    const prevSeason = seasons[seasonIdx - 1];
    return prevSeason ? prevSeason.episodes[prevSeason.episodes.length - 1] ?? null : null;
  }, [currentSeason, episode.id, seasons, seasonIdx]);

  const onEnded = useCallback(() => { if (settings.autoNext && nextEp) setCountdown(COUNTDOWN_SECONDS); }, [settings.autoNext, nextEp]);
  const nextHref = nextEp ? `/watch/${nextEp.id}?autoplay=1` : null;
  const goNext = useRef<() => void>(() => undefined);
  goNext.current = () => { if (nextHref) router.push(nextHref); };
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { goNext.current(); return; }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const shownSeason = seasons.find((s) => s.id === seasonId) ?? currentSeason;
  const pct = (id: string, dur: number | null) => {
    const p = progress[id]; const d = p?.durationSeconds ?? dur;
    return p && d ? Math.min(100, Math.round((p.positionSeconds / d) * 100)) : 0;
  };

  const epLabel = `Episode ${episode.number}${episode.title ? ` — ${episode.title}` : ""}`;

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-4 sm:px-6 lg:py-6">
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-muted">
        <Link href={`/anime/${anime.slug}`} className="hover:text-fg">← {anime.title}</Link>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-6">
        {/* Player */}
        <div className="min-w-0 lg:col-start-1">
          {!hydrated ? (
            <div className="skeleton aspect-video w-full" aria-busy="true" aria-label="Loading player" />
          ) : resolved.source && resolved.language ? (
            <VideoPlayer
              key={`${episode.id}`} source={resolved.source} language={resolved.language} languages={data.languages}
              startAt={startAt} skips={skips} speeds={data.settings.speeds} initialSpeed={settings.playbackSpeed}
              defaultQuality={data.settings.defaultQuality} show={data.settings.show} autoSkipIntro={settings.skipIntro} autoSkipOutro={settings.skipOutro}
              autoPlay={autoPlay} onEnded={onEnded} onProgress={onProgress}
              onSpeedChange={(s) => { if (Math.abs(s - settings.playbackSpeed) > 0.001) saveSettings({ playbackSpeed: s }); }}
              overlay={countdown !== null && nextEp ? (
                <div className="absolute inset-0 grid place-items-center bg-black/75 p-4 text-center" role="alertdialog" aria-label="Next episode">
                  <div className="grid gap-3">
                    <p className="text-sm text-muted">Next episode in <span className="font-bold text-lime-400">{Math.max(countdown, 0)}</span>…</p>
                    <div className="flex justify-center gap-2">
                      <button onClick={() => goNext.current()} className="inline-flex items-center gap-1.5 rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300"><SkipForward size={16} aria-hidden /> Play now</button>
                      <button onClick={() => setCountdown(null)} className="rounded-lg border border-line px-4 py-2 text-sm hover:border-lime-400/60">Cancel</button>
                    </div>
                  </div>
                </div>
              ) : undefined}
            />
          ) : (
            <div className="grid aspect-video w-full place-items-center rounded-2xl border border-dashed border-line bg-ink-850 p-6 text-center" role="status">
              <div>
                <p className="font-semibold">No playable source for this episode yet</p>
                <p className="mt-1 text-sm text-muted">Nothing has been configured for it. Check back later, or pick another episode.</p>
              </div>
            </div>
          )}
        </div>

        {/* Server + language + playback options */}
        <div className="grid min-w-0 gap-3 lg:col-start-1">
          {resolved.notes.length > 0 && <p role="status" className="rounded-lg border border-lime-400/30 bg-lime-400/10 px-3 py-2 text-sm text-lime-300">{resolved.notes.join(" ")}</p>}
          <OptionRow label="Servers" items={resolved.servers} isActive={(o) => o.server.id === resolved.server?.id} onPick={(o) => chooseServer(o.server.id)} text={(o) => o.server.label} />
          <OptionRow label="Language" items={resolved.languages} isActive={(l) => l.key === resolved.language?.key} onPick={chooseLanguage} text={(l) => l.label} />
          {resolved.elsewhere.length > 0 && (
            <OptionRow label="On other servers" items={resolved.elsewhere} isActive={() => false} onPick={chooseElsewhere} text={(e) => `${e.option.label} · ${e.serverLabel}`} />
          )}
          {saveNote && <p role="status" className="text-xs text-danger">{saveNote}</p>}
          {!signedIn && resolved.servers.length > 0 && <p className="text-xs text-muted">Your server and language choice is remembered in this browser. <Link href={`/login?next=${encodeURIComponent(here)}`} className="text-lime-400 hover:underline">Sign in</Link> to sync it across devices.</p>}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" className="accent-lime-400" checked={settings.autoNext} onChange={(e) => saveSettings({ autoNext: e.target.checked })} /> Auto Next</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" className="accent-lime-400" checked={settings.skipIntro} onChange={(e) => saveSettings({ skipIntro: e.target.checked })} /> Auto-skip intro</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" className="accent-lime-400" checked={settings.skipOutro} onChange={(e) => saveSettings({ skipOutro: e.target.checked })} /> Auto-skip outro</label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {prevEp ? <Link href={`/watch/${prevEp.id}`} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-lime-400/60"><ChevronLeft size={14} aria-hidden /> Previous</Link> : null}
            {nextEp ? <Link href={`/watch/${nextEp.id}`} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-lime-400/60">Next <ChevronRight size={14} aria-hidden /></Link> : null}
          </div>
          <WatchTogetherButton episodeId={episode.id} signedIn={signedIn} />
          {resolved.source && <ReportIssue signedIn={signedIn} sourceId={resolved.source.id} next={here} />}
          <details className="text-xs text-muted">
            <summary className="cursor-pointer hover:text-fg">Keyboard shortcuts</summary>
            <p className="mt-1">Space / K play·pause · ←/→ 5s · J/L 10s · ↑/↓ volume · M mute · F fullscreen · P picture-in-picture</p>
          </details>
        </div>

        {/* Episodes */}
        <aside aria-label="Episodes" className="min-w-0 rounded-2xl border border-line bg-ink-850 p-3 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-bold">Episodes</h2>
            {seasons.length > 1 && (
              <>
                <label htmlFor="season" className="sr-only">Season</label>
                <select id="season" value={shownSeason?.id} onChange={(e) => setSeasonId(e.target.value)} className="h-9 rounded-lg border border-line bg-ink-900 px-2 text-sm focus:border-lime-400">
                  {seasons.map((s) => <option key={s.id} value={s.id}>{s.title ?? `Season ${s.number}`}</option>)}
                </select>
              </>
            )}
          </div>
          <ol className="grid max-h-96 gap-1 overflow-y-auto lg:max-h-[calc(100dvh-14rem)]">
            {(shownSeason?.episodes ?? []).map((e) => {
              const current = e.id === episode.id;
              const watched = progress[e.id]?.completed === true;
              const p = pct(e.id, e.durationSeconds);
              return (
                <li key={e.id}>
                  <Link href={`/watch/${e.id}`} aria-current={current ? "page" : undefined}
                    className={`block rounded-lg border px-3 py-2 text-sm transition ${current ? "border-lime-400 bg-lime-400/10" : "border-transparent hover:border-line hover:bg-ink-800"}`}>
                    <span className="flex items-center gap-2">
                      <span className="relative h-10 w-[4.5rem] shrink-0 overflow-hidden rounded bg-ink-800">
                        {e.thumbnailUrl ? <Image src={e.thumbnailUrl} alt="" fill sizes="72px" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-sm font-bold text-lime-400/70" aria-hidden>{e.number}</span>}
                      </span>
                      <span className="min-w-0 flex-1"><span className="block truncate"><span className="font-semibold text-lime-400">{e.number}</span> <span className="ml-1">{e.title ?? `Episode ${e.number}`}</span></span>{e.releasedAt && <span className="block text-[11px] text-muted">{new Date(e.releasedAt).toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</span>}</span>
                      <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                        {current && <span className="rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">NOW</span>}
                        {watched && <Check size={14} className="text-lime-400" aria-label="Watched" />}
                        {e.durationSeconds ? `${Math.round(e.durationSeconds / 60)}m` : null}
                      </span>
                    </span>
                    {p > 0 && !watched && <span className="mt-1.5 block h-1 overflow-hidden rounded bg-ink-700" role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={`Watched ${p}%`}><span className="block h-full bg-lime-400" style={{ width: `${p}%` }} /></span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Info */}
        <section className="min-w-0 lg:col-start-1" aria-labelledby="ep-title">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">
            {anime.format.replace("_", " ")}{anime.isDemo && <span className="ml-2 rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">DEMO</span>}
          </p>
          <h1 id="ep-title" className="mt-1 text-xl font-extrabold sm:text-2xl">{anime.title}</h1>
          <p className="mt-1 text-sm text-muted">{epLabel}{anime.year ? ` · ${anime.year}` : ""}</p>
          {anime.description && <p className="mt-3 max-w-3xl text-sm leading-relaxed text-fg/90">{anime.description}</p>}
        </section>
      </div>
    </div>
  );
}
