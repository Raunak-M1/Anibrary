"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { Loader2, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCw, SkipForward, TriangleAlert, Volume2, VolumeX } from "lucide-react";
import { pickQuality, type Language, type LanguageOption, type Source } from "@/lib/player/selection";

type HlsType = import("hls.js").default;

/** Handle used by Watch2gether to read and drive the <video> from outside. Not used on the normal watch page. */
export interface PlayerController {
  get(): { position: number; playing: boolean; ready: boolean };
  /** Resolves false when the browser refused to start playback without a user gesture. */
  apply(position: number, playing: boolean): Promise<boolean>;
}

export interface VideoPlayerProps {
  source: Source;
  language: LanguageOption;
  languages: Language[];
  /** Where to start the very first load (resume point). Later source switches keep the current position instead. */
  startAt: number;
  skips: { intro: { start: number; end: number } | null; outro: { start: number; end: number } | null };
  speeds: number[];
  initialSpeed: number;
  defaultQuality: number | null;
  autoSkipIntro: boolean;
  autoSkipOutro: boolean;
  onEnded: () => void;
  onProgress: (position: number, duration: number) => void;
  /** Start playing as soon as the first load is ready (used after Auto Next). */
  autoPlay?: boolean;
  onSpeedChange?: (speed: number) => void;
  overlay?: ReactNode;
  /** Watch2gether: expose a handle, report user-driven play/pause/seek, and optionally lock the controls (non-hosts follow the host). */
  controllerRef?: MutableRefObject<PlayerController | null>;
  onControl?: (e: { kind: "play" | "pause" | "seek"; position: number }) => void;
  locked?: boolean;
  /** Hide optional controls (Owner setting). Everything shows when omitted. */
  show?: { speed: boolean; quality: boolean; pip: boolean };
}

// Manifests often label audio/subtitle tracks with ISO 639-2 codes; the DB uses 639-1.
const ALIASES: Record<string, string[]> = { ja: ["jpn"], hi: ["hin"], en: ["eng"], es: ["spa"], pt: ["por"], ar: ["ara"] };

function trackMatches(t: { lang?: string; name?: string }, lang: Language | undefined): boolean {
  if (!lang) return false;
  const code = lang.code.toLowerCase().split("-")[0]!;
  const l = (t.lang ?? "").toLowerCase();
  if (l && (l === code || l.startsWith(`${code}-`) || (ALIASES[code] ?? []).includes(l))) return true;
  return !!t.name && t.name.toLowerCase().includes(lang.label.toLowerCase());
}

const fmt = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

const btn = "grid h-9 w-9 place-items-center rounded-lg text-fg hover:bg-ink-700 disabled:opacity-40";
const sel = "h-9 max-w-full rounded-lg border border-line bg-ink-850 px-2 text-xs focus:border-lime-400";
const EMBED_TIMEOUT_MS = 20_000;

export function VideoPlayer(p: VideoPlayerProps) {
  const { source, language, languages } = p;
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<HlsType | null>(null);
  const lastTime = useRef(p.startAt);
  const firstLoad = useRef(true);
  const introDone = useRef(false);
  const outroDone = useRef(false);
  const progressRef = useRef(p.onProgress);
  progressRef.current = p.onProgress;

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [manifestReady, setManifestReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(p.initialSpeed);
  const [qualities, setQualities] = useState<number[]>([]);
  const [quality, setQuality] = useState<number | "auto">("auto");
  const [isFs, setIsFs] = useState(false);
  const [pipOk, setPipOk] = useState(false);
  const statusRef = useRef(status);
  statusRef.current = status;
  const autoPlayOnce = useRef(p.autoPlay === true);

  const isEmbed = source.providerType === "embed";
  const vttSubs = source.subtitles.filter((s) => s.fileUrl);

  useEffect(() => { setPipOk(typeof document !== "undefined" && !!document.pictureInPictureEnabled); }, []);

  // ───────── load / reload the active source (server switch, retry) ─────────
  useEffect(() => {
    setStatus("loading"); setErrorMsg(null); setNotice(null); setQualities([]); setQuality("auto"); setManifestReady(false);

    if (isEmbed) {
      // The embed's own page decides when it is usable; we can only observe its load event.
      const t = setTimeout(() => {
        if (statusRef.current === "loading") { setErrorMsg("The embedded player didn’t respond."); setStatus("error"); }
      }, EMBED_TIMEOUT_MS);
      return () => clearTimeout(t);
    }
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    // First load resumes; later loads (server switch / retry) keep the position the viewer was at.
    const seekTo = firstLoad.current ? p.startAt : lastTime.current;
    firstLoad.current = false;
    const fail = (msg: string) => { if (!cancelled) { setStatus("error"); setErrorMsg(msg); } };
    const onCanPlay = () => {
      if (cancelled) return;
      setStatus("ready");
      // Continue straight into the next episode after Auto Next (the viewer already interacted with the page).
      if (autoPlayOnce.current) { autoPlayOnce.current = false; void video.play().catch(() => undefined); }
    };
    const onMeta = () => { if (seekTo > 0 && Number.isFinite(video.duration) && seekTo < video.duration - 1) video.currentTime = seekTo; };
    const onErr = () => fail("This source failed to load.");
    video.addEventListener("canplay", onCanPlay, { once: true });
    video.addEventListener("error", onErr);

    (async () => {
      if (source.providerType === "mp4") {
        video.addEventListener("loadedmetadata", onMeta, { once: true });
        video.src = source.url; video.load();
        setManifestReady(true); // nothing to parse for MP4; lets the subtitle effect run
        return;
      }
      const Hls = (await import("hls.js")).default;
      if (cancelled) return;
      if (Hls.isSupported()) {
        const hls = new Hls({ startPosition: seekTo > 0 ? seekTo : -1 });
        hlsRef.current = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
          // Only qualities the source declares AND the stream actually contains are ever shown.
          const heights = data.levels.map((l) => l.height);
          const avail = source.qualities.filter((q) => heights.includes(q));
          setQualities(avail);
          const want = p.defaultQuality != null ? pickQuality(avail, p.defaultQuality) : null;
          if (want != null) {
            const idx = data.levels.findIndex((l) => l.height === want);
            if (idx >= 0) { hls.currentLevel = idx; setQuality(want); }
          }
          setManifestReady(true);
        });
        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;
          fail(data.type === Hls.ErrorTypes.NETWORK_ERROR ? "The stream couldn’t be reached." : "The stream couldn’t be played.");
          hls.destroy();
          if (hlsRef.current === hls) hlsRef.current = null;
        });
        hls.loadSource(source.url);
        hls.attachMedia(video);
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.addEventListener("loadedmetadata", onMeta, { once: true });
        video.src = source.url; video.load(); // native HLS (Safari): no quality/audio switching API
        setManifestReady(true);
      } else {
        fail("This browser can’t play this stream.");
      }
    })().catch(() => fail("The player failed to start."));

    return () => {
      cancelled = true;
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("error", onErr);
      hlsRef.current?.destroy(); hlsRef.current = null;
      video.removeAttribute("src"); video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- p.startAt/defaultQuality are read once per load by design
  }, [source.id, source.url, attempt]);

  // ───────── audio + subtitle selection (never reports success it can't verify) ─────────
  useEffect(() => {
    if (isEmbed || status !== "ready" || !manifestReady) return;
    const video = videoRef.current; if (!video) return;
    const hls = hlsRef.current;
    const msgs: string[] = [];
    const lang = (id: number | null) => languages.find((l) => l.id === id);

    const audioLang = lang(language.audioLanguageId);
    const distinctAudio = new Set(source.audio.map((a) => `${a.languageId}:${a.kind}`)).size;
    if (hls && hls.audioTracks.length > 1) {
      const idx = hls.audioTracks.findIndex((t) => trackMatches(t, audioLang));
      if (idx >= 0) { if (hls.audioTrack !== idx) hls.audioTrack = idx; }
      else msgs.push(`This stream doesn’t expose a ${audioLang?.label ?? "matching"} audio track. Try another server.`);
    } else if (distinctAudio > 1) {
      msgs.push("This source carries a single audio stream, so the audio can’t be switched here. Try another server for that language.");
    }

    const subLang = lang(language.subtitleLanguageId);
    const modes = Array.from(video.textTracks);
    if (language.subtitleLanguageId == null) {
      modes.forEach((t) => { t.mode = "disabled"; });
      if (hls) hls.subtitleTrack = -1;
    } else {
      const file = source.subtitles.find((s) => s.languageId === language.subtitleLanguageId && s.fileUrl);
      if (file) {
        modes.forEach((t) => { t.mode = t.id === `sub-${file.languageId}` ? "showing" : "disabled"; });
        if (hls) hls.subtitleTrack = -1;
      } else if (hls && hls.subtitleTracks.length > 0) {
        const idx = hls.subtitleTracks.findIndex((t) => trackMatches(t, subLang));
        if (idx >= 0) { hls.subtitleTrack = idx; hls.subtitleDisplay = true; }
        else msgs.push(`The ${subLang?.label ?? "selected"} subtitles aren’t present in this stream.`);
      } else {
        const t = modes.find((m) => trackMatches({ lang: m.language, name: m.label }, subLang));
        if (t) { modes.forEach((m) => { m.mode = m === t ? "showing" : "disabled"; }); }
        else msgs.push(`The ${subLang?.label ?? "selected"} subtitles aren’t available from this source.`);
      }
    }
    setNotice(msgs.length ? msgs.join(" ") : null);
  }, [language.key, source.id, status, manifestReady, isEmbed, languages, language.audioLanguageId, language.subtitleLanguageId, source.audio, source.subtitles]);

  // ───────── progress: periodic, on pause/end, and when the page is hidden ─────────
  const report = useCallback(() => {
    const v = videoRef.current;
    if (v && Number.isFinite(v.duration) && v.duration > 0 && v.currentTime >= 1) progressRef.current(v.currentTime, v.duration);
  }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(report, 15_000);
    return () => clearInterval(t);
  }, [playing, report]);
  useEffect(() => {
    const hide = () => { if (document.visibilityState === "hidden") report(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", report);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("pagehide", report); report(); };
  }, [report]);

  // ───────── fullscreen state ─────────
  useEffect(() => {
    const on = () => setIsFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // ───────── actions ─────────
  const v = () => videoRef.current;
  const onControlRef = useRef(p.onControl);
  onControlRef.current = p.onControl;
  useEffect(() => {
    if (!p.controllerRef) return;
    const ref = p.controllerRef;
    ref.current = {
      get() { const el = videoRef.current; return { position: el?.currentTime ?? 0, playing: !!el && !el.paused && !el.ended, ready: !!el && el.readyState >= 2 }; },
      async apply(position, playing) {
        const el = videoRef.current; if (!el) return false;
        if (Math.abs(el.currentTime - position) > 1.5) el.currentTime = Math.max(0, position);
        if (playing && el.paused) { try { await el.play(); } catch { return false; } }
        if (!playing && !el.paused) el.pause();
        return true;
      },
    };
    return () => { ref.current = null; };
  }, [p.controllerRef]);
  const locked = p.locked === true;
  const togglePlay = useCallback(() => { const el = v(); if (!el || p.locked) return; if (el.paused) void el.play().catch(() => undefined); else el.pause(); }, [p.locked]);
  const seekBy = useCallback((d: number) => { const el = v(); if (el && !p.locked && Number.isFinite(el.duration)) el.currentTime = Math.max(0, Math.min(el.duration, el.currentTime + d)); }, [p.locked]);
  const toggleMute = useCallback(() => { const el = v(); if (el) el.muted = !el.muted; }, []);
  const changeVolume = useCallback((n: number) => { const el = v(); if (el) { el.volume = Math.max(0, Math.min(1, n)); if (n > 0) el.muted = false; } }, []);
  const toggleFs = useCallback(() => {
    const el = wrapRef.current, vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
    else vid?.webkitEnterFullscreen?.(); // iOS Safari only fullscreens the <video>
  }, []);
  const togglePip = useCallback(() => {
    const el = v(); if (!el) return;
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => undefined);
    else void el.requestPictureInPicture?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (isEmbed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input,select,textarea,button,a,[contenteditable=true]"))) return;
      const k = e.key.toLowerCase();
      const act: Record<string, () => void> = {
        " ": togglePlay, k: togglePlay, arrowleft: () => seekBy(-5), arrowright: () => seekBy(5), j: () => seekBy(-10), l: () => seekBy(10),
        arrowup: () => changeVolume((v()?.volume ?? 1) + 0.1), arrowdown: () => changeVolume((v()?.volume ?? 1) - 0.1),
        m: toggleMute, f: toggleFs, p: togglePip,
      };
      if (act[k]) { e.preventDefault(); act[k]!(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isEmbed, togglePlay, seekBy, changeVolume, toggleMute, toggleFs, togglePip]);

  const setLevel = (q: number | "auto") => {
    const hls = hlsRef.current; if (!hls) return;
    if (q === "auto") { hls.currentLevel = -1; setQuality("auto"); return; }
    const idx = hls.levels.findIndex((l) => l.height === q);
    if (idx >= 0) { hls.currentLevel = idx; setQuality(q); }
  };

  // ───────── time-driven: skip windows ─────────
  const t = time;
  const inIntro = !!p.skips.intro && t >= p.skips.intro.start && t < p.skips.intro.end;
  const inOutro = !!p.skips.outro && t >= p.skips.outro.start && t < p.skips.outro.end;
  const onTimeUpdate = () => {
    const el = v(); if (!el) return;
    lastTime.current = el.currentTime; setTime(el.currentTime);
    const { intro, outro } = p.skips;
    if (p.autoSkipIntro && intro && !introDone.current && el.currentTime >= intro.start && el.currentTime < intro.end) { introDone.current = true; el.currentTime = intro.end; }
    if (p.autoSkipOutro && outro && !outroDone.current && el.currentTime >= outro.start && el.currentTime < outro.end) { outroDone.current = true; el.currentTime = outro.end; }
  };
  const skip = (w: { end: number }) => { const el = v(); if (el && !p.locked) el.currentTime = w.end; };

  return (
    <div ref={wrapRef} className="overflow-hidden rounded-2xl border border-line bg-black [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
      <div className="relative aspect-video w-full bg-black [:fullscreen_&]:aspect-auto [:fullscreen_&]:flex-1">
        {isEmbed ? (
          <iframe
            key={`${source.id}:${attempt}`} src={source.url} title="Embedded video player" className="absolute inset-0 h-full w-full"
            allow="autoplay; fullscreen; picture-in-picture" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
            onLoad={() => setStatus("ready")}
          />
        ) : (
          <video
            ref={videoRef} className="absolute inset-0 h-full w-full" playsInline preload="metadata"
            crossOrigin={vttSubs.length ? "anonymous" : undefined}
            onClick={togglePlay}
            onTimeUpdate={onTimeUpdate}
            onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
            onPlay={(e) => { setPlaying(true); onControlRef.current?.({ kind: "play", position: e.currentTarget.currentTime }); }}
            onPause={(e) => { setPlaying(false); report(); onControlRef.current?.({ kind: "pause", position: e.currentTarget.currentTime }); }}
            onSeeked={(e) => onControlRef.current?.({ kind: "seek", position: e.currentTarget.currentTime })}
            onWaiting={() => setBuffering(true)} onPlaying={() => setBuffering(false)}
            onEnded={() => { setPlaying(false); report(); p.onEnded(); }}
            onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
            onRateChange={(e) => { setSpeed(e.currentTarget.playbackRate); p.onSpeedChange?.(e.currentTarget.playbackRate); }}
            onLoadedMetadata={(e) => { e.currentTarget.playbackRate = speed; }}
          >
            {vttSubs.map((s) => {
              const l = languages.find((x) => x.id === s.languageId);
              return <track key={s.languageId} id={`sub-${s.languageId}`} kind="subtitles" src={s.fileUrl!} srcLang={l?.code ?? "und"} label={s.label ?? l?.label ?? "Subtitles"} />;
            })}
          </video>
        )}

        {status === "loading" && (
          <div className="absolute inset-0 grid place-items-center bg-black/60" role="status" aria-live="polite">
            <span className="flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={18} aria-hidden /> Loading source…</span>
          </div>
        )}
        {status === "ready" && buffering && playing && <div className="pointer-events-none absolute right-3 top-3"><Loader2 className="animate-spin text-lime-400" size={20} aria-label="Buffering" /></div>}
        {status === "error" && (
          <div className="absolute inset-0 grid place-items-center bg-black/80 p-4 text-center" role="alert">
            <div className="grid max-w-sm justify-items-center gap-3">
              <TriangleAlert className="text-danger" aria-hidden />
              <p className="text-sm">{errorMsg ?? "This source couldn’t be played."}</p>
              <p className="text-xs text-muted">Retry, or choose another server below.</p>
              <button onClick={() => setAttempt((n) => n + 1)} className="inline-flex items-center gap-2 rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300"><RotateCw size={16} aria-hidden /> Retry</button>
            </div>
          </div>
        )}

        {!isEmbed && !locked && status === "ready" && (inIntro || inOutro) && (
          <div className="absolute bottom-3 right-3 flex gap-2">
            {inIntro && p.skips.intro && <button onClick={() => skip(p.skips.intro!)} className="inline-flex items-center gap-1.5 rounded-lg bg-lime-400 px-3 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300"><SkipForward size={16} aria-hidden /> Skip Intro</button>}
            {inOutro && p.skips.outro && <button onClick={() => skip(p.skips.outro!)} className="inline-flex items-center gap-1.5 rounded-lg bg-lime-400 px-3 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300"><SkipForward size={16} aria-hidden /> Skip Outro</button>}
          </div>
        )}
        {p.overlay}
      </div>

      {isEmbed ? (
        <p className="border-t border-line bg-ink-900 px-3 py-2 text-xs text-muted">{p.controllerRef ? "This source is an embedded player, so it cannot be kept in sync. Ask the host to pick a server without “embed”, or watch together manually. " : ""}Embedded player: controls, quality, skip buttons and progress tracking are provided by the host, so they aren’t available here.</p>
      ) : (
        <div className="border-t border-line bg-ink-900 p-2">
          <div className="flex items-center gap-2 px-1">
            <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted" aria-hidden>{fmt(time)}</span>
            <input type="range" min={0} max={Math.max(duration, 1)} step={1} value={Math.min(time, Math.max(duration, 1))} disabled={status !== "ready" || !duration || locked}
              onChange={(e) => { const el = v(); if (el) el.currentTime = Number(e.target.value); }}
              aria-label="Seek" aria-valuetext={`${fmt(time)} of ${fmt(duration)}`} className="h-2 min-w-0 flex-1 accent-lime-400" />
            <span className="w-12 shrink-0 text-xs tabular-nums text-muted" aria-hidden>{fmt(duration)}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <button onClick={togglePlay} disabled={status !== "ready" || locked} className={btn} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
            <button onClick={toggleMute} className={btn} aria-label={muted || volume === 0 ? "Unmute" : "Mute"}>{muted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
            <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(e) => changeVolume(Number(e.target.value))} aria-label="Volume" className="hidden w-20 accent-lime-400 sm:block" />
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {p.show?.speed !== false && <><label className="sr-only" htmlFor="spd">Playback speed</label>
              <select id="spd" className={sel} value={speed} onChange={(e) => { const el = v(); if (el) el.playbackRate = Number(e.target.value); }}>
                {(p.speeds.includes(speed) ? p.speeds : [...p.speeds, speed].sort((a, b) => a - b)).map((s) => <option key={s} value={s}>{s}×</option>)}
              </select></>}
              {qualities.length > 0 && p.show?.quality !== false && (
                <>
                  <label className="sr-only" htmlFor="qual">Quality</label>
                  <select id="qual" className={sel} value={quality} onChange={(e) => setLevel(e.target.value === "auto" ? "auto" : Number(e.target.value))}>
                    <option value="auto">Auto</option>
                    {[...qualities].sort((a, b) => b - a).map((q) => <option key={q} value={q}>{q}p</option>)}
                  </select>
                </>
              )}
              {pipOk && p.show?.pip !== false && <button onClick={togglePip} className={btn} aria-label="Picture in picture"><PictureInPicture2 size={18} /></button>}
              <button onClick={toggleFs} className={btn} aria-label={isFs ? "Exit fullscreen" : "Fullscreen"}>{isFs ? <Minimize size={18} /> : <Maximize size={18} />}</button>
            </div>
          </div>
        </div>
      )}
      {notice && <p role="status" className="border-t border-line bg-ink-850 px-3 py-2 text-xs text-lime-300">{notice}</p>}
    </div>
  );
}
