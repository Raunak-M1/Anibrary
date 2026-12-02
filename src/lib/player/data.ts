import "server-only";
import { supabaseConfigured } from "../config";
import { createUserClient, getVerifiedUser } from "../supabase/server";
import type { AudioKind, Language, Preferences, ProviderType, Server, Source } from "./selection.ts";

export interface EpisodeLite { id: string; number: number; title: string | null; durationSeconds: number | null; seasonId: string; thumbnailUrl: string | null; releasedAt: string | null }
export interface PlayerSettings {
  rememberServer: boolean; rememberLanguage: boolean; autoNext: boolean; skipIntro: boolean; skipOutro: boolean;
  playbackSpeed: number; defaultQuality: number | null; speeds: number[];
  /** Owner-controlled visibility of optional controls. */
  show: { speed: boolean; quality: boolean; pip: boolean };
}
export interface ProgressRow { positionSeconds: number; durationSeconds: number | null; completed: boolean }

export interface PlaybackData {
  episode: EpisodeLite & { introStart: number | null; introEnd: number | null; outroStart: number | null; outroEnd: number | null };
  anime: { id: string; slug: string; title: string; description: string | null; format: string; status: string; year: number | null; isDemo: boolean };
  seasons: { id: string; number: number; title: string | null; episodes: EpisodeLite[] }[];
  servers: Server[];
  languages: Language[];
  sources: Source[];
  viewer: { signedIn: boolean };
  prefs: Preferences;
  settings: PlayerSettings;
  progress: Record<string, ProgressRow>; // episodeId → progress (signed-in only)
}

export type PlaybackResult =
  | { ok: true; data: PlaybackData }
  | { ok: false; reason: "not_configured" | "not_found" | "error" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

// Explicit column list is REQUIRED: video_sources has column-level grants (internal columns are not readable).
const SOURCE_COLS =
  "id,server_id,url,provider_type,enabled,priority,qualities,display_label,intro_start,intro_end,outro_start,outro_end," +
  "audio_tracks(language_id,kind,label,is_default),subtitle_tracks(language_id,label,file_url,format,is_default)";

interface SourceRow {
  id: string; server_id: string; url: string; provider_type: ProviderType; enabled: boolean; priority: number; qualities: number[];
  display_label: string | null; intro_start: number | null; intro_end: number | null; outro_start: number | null; outro_end: number | null;
  audio_tracks: { language_id: number; kind: AudioKind; label: string | null; is_default: boolean }[];
  subtitle_tracks: { language_id: number; label: string | null; file_url: string | null; format: string | null; is_default: boolean }[];
}

export async function getEpisodePlayback(episodeId: string): Promise<PlaybackResult> {
  if (!UUID.test(episodeId)) return { ok: false, reason: "not_found" };
  if (!supabaseConfigured()) return { ok: false, reason: "not_configured" };
  try {
    const sb = await createUserClient();

    // RLS hides unpublished episodes and archived anime, so "not found" also covers "not public".
    const { data: ep, error } = await sb.from("episodes")
      .select("id,number,title,duration_seconds,season_id,thumbnail_url,released_at,intro_start,intro_end,outro_start,outro_end,seasons(id,anime_id,anime(id,slug,title,description,format,status,release_year,is_demo))")
      .eq("id", episodeId).maybeSingle();
    if (error) return { ok: false, reason: "error" };
    if (!ep) return { ok: false, reason: "not_found" };
    const season = (ep as unknown as { seasons: { id: string; anime_id: string; anime: { id: string; slug: string; title: string; description: string | null; format: string; status: string; release_year: number | null; is_demo: boolean } | null } | null }).seasons;
    if (!season?.anime) return { ok: false, reason: "not_found" };
    const a = season.anime;

    const [seasonsQ, sourcesQ, serversQ, languagesQ, settingsQ, user] = await Promise.all([
      sb.from("seasons").select("id,number,title,episodes(id,number,title,duration_seconds,season_id,thumbnail_url,released_at)").eq("anime_id", a.id),
      sb.from("video_sources").select(SOURCE_COLS).eq("episode_id", episodeId),
      sb.from("video_servers").select("id,label,sort_order"),
      sb.from("languages").select("id,code,label,sort_order"),
      sb.from("site_settings").select("value").eq("key", "player").maybeSingle(),
      getVerifiedUser(),
    ]);
    if (seasonsQ.error || sourcesQ.error || serversQ.error || languagesQ.error) return { ok: false, reason: "error" };

    const lite = (e: { id: string; number: number | string; title: string | null; duration_seconds: number | null; season_id: string; thumbnail_url: string | null; released_at: string | null }): EpisodeLite =>
      ({ id: e.id, number: Number(e.number), title: e.title, durationSeconds: e.duration_seconds, seasonId: e.season_id, thumbnailUrl: e.thumbnail_url, releasedAt: e.released_at });
    const seasons = (seasonsQ.data ?? [])
      .map((s) => ({ id: s.id as string, number: s.number as number, title: s.title as string | null, episodes: ((s.episodes ?? []) as Parameters<typeof lite>[0][]).map(lite).sort((x, y) => x.number - y.number) }))
      .filter((s) => s.episodes.length > 0)
      .sort((x, y) => x.number - y.number);

    const sources: Source[] = ((sourcesQ.data ?? []) as unknown as SourceRow[]).map((r) => ({
      id: r.id, serverId: r.server_id, url: r.url, providerType: r.provider_type, enabled: r.enabled, priority: r.priority,
      qualities: r.qualities ?? [], displayLabel: r.display_label,
      introStart: r.intro_start, introEnd: r.intro_end, outroStart: r.outro_start, outroEnd: r.outro_end,
      audio: (r.audio_tracks ?? []).map((t) => ({ languageId: t.language_id, kind: t.kind, label: t.label, isDefault: t.is_default })),
      // Browsers only render WebVTT through <track>. A subtitle file in any other format is dropped here so the
      // UI never offers a subtitle it cannot display. file_url = null means the stream/provider supplies it.
      subtitles: (r.subtitle_tracks ?? [])
        .filter((t) => t.file_url === null || t.format === "vtt")
        .map((t) => ({ languageId: t.language_id, label: t.label, fileUrl: t.file_url, isDefault: t.is_default })),
    }));

    const siteSetting = (settingsQ.data?.value ?? {}) as { speeds?: unknown; autoNext?: unknown; defaultQuality?: unknown; showSpeed?: unknown; showQuality?: unknown; showPip?: unknown };
    const speeds = Array.isArray(siteSetting.speeds) ? siteSetting.speeds.filter((n): n is number => typeof n === "number" && n >= 0.25 && n <= 3) : [];
    const settings: PlayerSettings = {
      rememberServer: true, rememberLanguage: true,
      autoNext: typeof siteSetting.autoNext === "boolean" ? siteSetting.autoNext : true,
      skipIntro: false, skipOutro: false, playbackSpeed: 1,
      defaultQuality: typeof siteSetting.defaultQuality === "number" ? siteSetting.defaultQuality : null,
      speeds: speeds.length ? speeds : DEFAULT_SPEEDS,
      show: { speed: siteSetting.showSpeed !== false, quality: siteSetting.showQuality !== false, pip: siteSetting.showPip !== false },
    };
    let prefs: Preferences = {};
    const progress: Record<string, ProgressRow> = {};

    if (user) {
      const [prefQ, progQ] = await Promise.all([
        sb.from("user_preferences").select("remember_server,remember_language,last_server_id,last_audio_language_id,last_audio_kind,last_subtitle_language_id,default_audio_language_id,default_subtitle_language_id,default_quality,auto_next,skip_intro,skip_outro,playback_speed").eq("user_id", user.id).maybeSingle(),
        sb.from("watch_progress").select("episode_id,position_seconds,duration_seconds,completed").in("episode_id", seasons.flatMap((s) => s.episodes.map((e) => e.id))),
      ]);
      const p = prefQ.data;
      if (p) {
        settings.rememberServer = p.remember_server; settings.rememberLanguage = p.remember_language;
        settings.autoNext = p.auto_next; settings.skipIntro = p.skip_intro; settings.skipOutro = p.skip_outro;
        settings.playbackSpeed = Number(p.playback_speed);
        if (p.default_quality) settings.defaultQuality = p.default_quality;
        prefs = {
          serverId: p.remember_server ? p.last_server_id : null,
          audioLanguageId: p.remember_language ? p.last_audio_language_id ?? p.default_audio_language_id : p.default_audio_language_id,
          audioKind: p.remember_language ? p.last_audio_kind : null,
          subtitleLanguageId: p.remember_language ? p.last_subtitle_language_id ?? p.default_subtitle_language_id : p.default_subtitle_language_id,
        };
      }
      for (const r of progQ.data ?? []) {
        progress[r.episode_id as string] = { positionSeconds: r.position_seconds as number, durationSeconds: r.duration_seconds as number | null, completed: r.completed as boolean };
      }
    }

    return {
      ok: true,
      data: {
        episode: { ...lite({ id: ep.id as string, number: ep.number as number, title: ep.title as string | null, duration_seconds: ep.duration_seconds as number | null, season_id: ep.season_id as string, thumbnail_url: ep.thumbnail_url as string | null, released_at: ep.released_at as string | null }),
          introStart: ep.intro_start as number | null, introEnd: ep.intro_end as number | null, outroStart: ep.outro_start as number | null, outroEnd: ep.outro_end as number | null },
        anime: { id: a.id, slug: a.slug, title: a.title, description: a.description, format: a.format, status: a.status, year: a.release_year, isDemo: a.is_demo },
        seasons,
        servers: (serversQ.data ?? []).map((s) => ({ id: s.id as string, label: s.label as string, sortOrder: s.sort_order as number })),
        languages: (languagesQ.data ?? []).map((l) => ({ id: l.id as number, code: l.code as string, label: l.label as string, sortOrder: l.sort_order as number })),
        sources, viewer: { signedIn: !!user }, prefs, settings, progress,
      },
    };
  } catch {
    return { ok: false, reason: "error" };
  }
}
