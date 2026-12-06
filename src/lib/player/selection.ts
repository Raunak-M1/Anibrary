/**
 * Pure player selection logic. No I/O, so every rule here is unit-tested.
 *
 * Rules enforced:
 *  - Only enabled sources are considered (the DB also filters; this is defence in depth).
 *  - A server appears only if it has at least one usable source for THIS episode.
 *  - A language option appears only if the chosen server's source actually has that track.
 *  - Audio (sub = original audio, dub = localized audio) and subtitle tracks are distinct types.
 *  - Qualities are exactly what the active source declares; nothing is invented.
 *  - A saved preference is applied only if it still resolves to an available option.
 */

export type ProviderType = "hls" | "mp4" | "dash" | "embed";
export type AudioKind = "sub" | "dub";

export interface Language { id: number; code: string; label: string; sortOrder: number }
export interface AudioTrack { languageId: number; kind: AudioKind; label: string | null; isDefault: boolean }
export interface SubtitleTrack { languageId: number; label: string | null; fileUrl: string | null; isDefault: boolean }
export interface Server { id: string; label: string; sortOrder: number }

export interface Source {
  id: string; serverId: string; url: string; providerType: ProviderType; enabled: boolean; priority: number;
  qualities: number[]; displayLabel: string | null;
  introStart: number | null; introEnd: number | null; outroStart: number | null; outroEnd: number | null;
  audio: AudioTrack[]; subtitles: SubtitleTrack[];
}

export interface Preferences {
  serverId?: string | null;
  audioLanguageId?: number | null;
  audioKind?: AudioKind | null;
  subtitleLanguageId?: number | null;
  defaultQuality?: number | null;
}

export interface ServerOption { server: Server; sourceId: string }
export interface LanguageOption {
  key: string;                        // stable id for UI selection
  audioLanguageId: number; audioKind: AudioKind;
  subtitleLanguageId: number | null;  // null = no subtitle overlay
  label: string;
}

/** A language that the current server cannot play but another server can (a separate dub/sub stream). Picking it switches server. */
export interface ElsewhereOption { option: LanguageOption; serverId: string; serverLabel: string }

export interface Resolved {
  servers: ServerOption[];
  elsewhere: ElsewhereOption[];
  server: Server | null;
  source: Source | null;
  languages: LanguageOption[];
  language: LanguageOption | null;
  qualities: number[];
  /** Why a saved preference was not applied, for UI feedback. */
  notes: string[];
}

/** Provider types this player can actually play. A source we cannot play is not offered (no dead buttons). */
export const PLAYABLE_PROVIDERS: readonly ProviderType[] = ["hls", "mp4", "embed"];
const usable = (s: Source) => s.enabled && s.url.startsWith("https://") && PLAYABLE_PROVIDERS.includes(s.providerType);

export function buildServerOptions(servers: Server[], sources: Source[]): ServerOption[] {
  const byServer = new Map<string, Source[]>();
  for (const s of sources.filter(usable)) byServer.set(s.serverId, [...(byServer.get(s.serverId) ?? []), s]);
  return servers
    .filter((sv) => byServer.has(sv.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label))
    .map((server) => {
      const best = [...byServer.get(server.id)!].sort((a, b) => a.priority - b.priority)[0]!;
      return { server, sourceId: best.id };
    });
}

const kindLabel = (k: AudioKind) => (k === "dub" ? "Dub" : "Sub");

/**
 * Language options for one source. Dub audio is offered as-is. A "sub" (original audio) option is
 * offered once per subtitle track available, plus a no-subtitle option when the audio is original.
 * Subtitle languages never become audio options.
 */
export function buildLanguageOptions(source: Source, languages: Language[]): LanguageOption[] {
  const lang = new Map(languages.map((l) => [l.id, l]));
  const order = (id: number) => lang.get(id)?.sortOrder ?? 999;
  const out: LanguageOption[] = [];
  for (const a of source.audio) {
    const al = lang.get(a.languageId);
    if (!al) continue; // disabled/unknown language → not shown
    if (a.kind === "dub") {
      out.push({ key: `a${a.languageId}:dub:s-`, audioLanguageId: a.languageId, audioKind: "dub", subtitleLanguageId: null, label: `${al.label} (Dub)` });
      continue;
    }
    const subs = source.subtitles.filter((s) => lang.has(s.languageId));
    if (subs.length === 0) {
      out.push({ key: `a${a.languageId}:sub:s-`, audioLanguageId: a.languageId, audioKind: "sub", subtitleLanguageId: null, label: `${al.label} (Sub)` });
    } else {
      for (const s of subs) {
        const sl = lang.get(s.languageId)!;
        out.push({ key: `a${a.languageId}:sub:s${s.languageId}`, audioLanguageId: a.languageId, audioKind: "sub", subtitleLanguageId: s.languageId, label: `${al.label} audio · ${sl.label} subs` });
      }
    }
  }
  return out.sort((x, y) => order(x.audioLanguageId) - order(y.audioLanguageId) || x.label.localeCompare(y.label));
}

export function pickLanguage(options: LanguageOption[], prefs: Preferences, source: Source): LanguageOption | null {
  if (options.length === 0) return null;
  // 1. exact saved audio kind + language (+ subtitle if it still exists)
  if (prefs.audioLanguageId != null && prefs.audioKind) {
    const same = options.filter((o) => o.audioLanguageId === prefs.audioLanguageId && o.audioKind === prefs.audioKind);
    const exact = same.find((o) => o.subtitleLanguageId === (prefs.subtitleLanguageId ?? null));
    if (exact) return exact;
    if (same[0]) return same[0];
  }
  // 2. a default subtitle language: keep the source's default audio and add that subtitle track when it exists
  const defAudio = source.audio.find((a) => a.isDefault);
  if (prefs.subtitleLanguageId != null) {
    const withSub = options.find((o) => o.subtitleLanguageId === prefs.subtitleLanguageId && (!defAudio || (o.audioLanguageId === defAudio.languageId && o.audioKind === defAudio.kind)));
    if (withSub) return withSub;
  }
  // 3. the source's own default audio
  const def = defAudio;
  if (def) {
    const o = options.find((x) => x.audioLanguageId === def.languageId && x.audioKind === def.kind);
    if (o) return o;
  }
  return options[0]!;
}

/** Language options that exist only on other servers, each listed once under the first server (in display order) that has it. */
export function languagesElsewhere(options: ServerOption[], sources: Source[], languages: Language[], currentServerId: string, current: LanguageOption[]): ElsewhereOption[] {
  const have = new Set(current.map((l) => l.key));
  const out: ElsewhereOption[] = [];
  for (const o of options) {
    if (o.server.id === currentServerId) continue;
    const src = sources.find((s) => s.id === o.sourceId);
    if (!src) continue;
    for (const l of buildLanguageOptions(src, languages)) {
      if (have.has(l.key)) continue;
      have.add(l.key);
      out.push({ option: l, serverId: o.server.id, serverLabel: o.server.label });
    }
  }
  return out;
}

export function resolvePlayback(
  servers: Server[], sources: Source[], languages: Language[], prefs: Preferences, explicit?: { serverId?: string; languageKey?: string },
): Resolved {
  const notes: string[] = [];
  const options = buildServerOptions(servers, sources);
  if (options.length === 0) return { servers: [], elsewhere: [], server: null, source: null, languages: [], language: null, qualities: [], notes };

  let chosen = explicit?.serverId ? options.find((o) => o.server.id === explicit.serverId) : undefined;
  if (!chosen && prefs.serverId) {
    chosen = options.find((o) => o.server.id === prefs.serverId);
    if (!chosen) notes.push("Your last server isn’t available for this episode, so another one was selected.");
  }
  chosen ??= options[0]!;
  const source = sources.find((s) => s.id === chosen!.sourceId)!;

  const langs = buildLanguageOptions(source, languages);
  let language: LanguageOption | null = null;
  if (explicit?.languageKey) language = langs.find((l) => l.key === explicit.languageKey) ?? null;
  if (!language) {
    language = pickLanguage(langs, prefs, source);
    if (prefs.audioLanguageId != null && language && !(language.audioLanguageId === prefs.audioLanguageId && language.audioKind === prefs.audioKind)) {
      notes.push("Your preferred language isn’t available for this episode, so another one was selected.");
    }
  }
  return { servers: options, elsewhere: languagesElsewhere(options, sources, languages, chosen.server.id, langs), server: chosen.server, source, languages: langs, language, qualities: [...source.qualities].sort((a, b) => a - b), notes };
}

/** Highest declared quality that does not exceed the preference; falls back to the lowest declared. Null if none declared. */
export function pickQuality(qualities: number[], preferred: number | null | undefined): number | null {
  if (qualities.length === 0) return null;
  const sorted = [...qualities].sort((a, b) => a - b);
  if (preferred == null) return sorted[sorted.length - 1]!;
  const fit = sorted.filter((q) => q <= preferred);
  return fit.length ? fit[fit.length - 1]! : sorted[0]!;
}

/** Skip windows come from stored timestamps only. Returns null when not configured or invalid. */
export function skipWindow(start: number | null, end: number | null, duration?: number | null): { start: number; end: number } | null {
  if (start == null || end == null) return null;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return null;
  if (duration && end > duration) return null;
  return { start, end };
}

/** Episode-level timestamps, overridden by source-level ones when the source defines them. */
export function effectiveSkips(
  ep: { introStart: number | null; introEnd: number | null; outroStart: number | null; outroEnd: number | null; duration: number | null },
  src: Pick<Source, "introStart" | "introEnd" | "outroStart" | "outroEnd">,
) {
  const intro = skipWindow(src.introStart, src.introEnd, ep.duration) ?? skipWindow(ep.introStart, ep.introEnd, ep.duration);
  const outro = skipWindow(src.outroStart, src.outroEnd, ep.duration) ?? skipWindow(ep.outroStart, ep.outroEnd, ep.duration);
  return { intro, outro };
}

/** An episode counts as watched when two minutes or less remain. */
export const WATCHED_TAIL_SECONDS = 120;

/**
 * Progress is only recorded for real playback data.
 * Watched = `position >= duration - 120`. When the duration is unknown the player's
 * `ended` event is the only thing that can mark it watched.
 */
export function progressUpdate(position: number, duration: number | null, ended = false): { position: number; duration: number | null; completed: boolean } | null {
  if (!Number.isFinite(position) || position < 1) return null;
  if (duration != null && (!Number.isFinite(duration) || duration <= 0)) return null;
  const p = Math.floor(position);
  const completed = duration ? p >= Math.floor(duration) - WATCHED_TAIL_SECONDS : ended === true;
  return { position: duration ? Math.min(p, Math.floor(duration)) : p, duration: duration ? Math.floor(duration) : null, completed };
}

/**
 * Automatic status for a whole anime. There is no manual control.
 * Watched only when every published episode is watched AND the anime itself is finished;
 * a RELEASING title stays "watching", and a newly published episode pulls it back to "watching".
 */
export function animeStatus(
  watchedEpisodes: number,
  publishedEpisodes: number,
  animeStatusCode: string,
): "watching" | "watched" | null {
  if (watchedEpisodes <= 0 && publishedEpisodes <= 0) return null;
  if (watchedEpisodes <= 0) return null;
  const allDone = publishedEpisodes > 0 && watchedEpisodes >= publishedEpisodes;
  const stillAiring = animeStatusCode === "RELEASING" || animeStatusCode === "NOT_YET_RELEASED";
  return allDone && !stillAiring ? "watched" : "watching";
}

/** Resume point: none if effectively finished or at the very start. */
export function resumePosition(position: number | null, duration: number | null, completed: boolean): number {
  if (!position || completed) return 0;
  if (duration && position >= duration - 15) return 0;
  return position < 5 ? 0 : position;
}

export type NextEpisode = { id: string; number: number } | null;
/** Next published episode by number within the same season; null at the end. */
export function nextEpisode(current: { id: string }, episodes: { id: string; number: number }[]): NextEpisode {
  const sorted = [...episodes].sort((a, b) => a.number - b.number);
  const i = sorted.findIndex((e) => e.id === current.id);
  return i >= 0 && i < sorted.length - 1 ? sorted[i + 1]! : null;
}
