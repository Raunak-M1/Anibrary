import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

const QUALITIES = [144, 240, 360, 480, 720, 1080, 1440, 2160] as const;

// Dark only: `theme` is no longer accepted. z.object strips unknown keys, so an old client
// that still sends `theme` is ignored rather than rejected.
const Body = z.object({
  rememberServer: z.boolean().optional(),
  rememberLanguage: z.boolean().optional(),
  defaultAudioLanguageId: z.number().int().positive().nullable().optional(),
  defaultQuality: z.number().refine((n) => (QUALITIES as readonly number[]).includes(n)).nullable().optional(),
  autoNext: z.boolean().optional(),
  skipIntro: z.boolean().optional(),
  skipOutro: z.boolean().optional(),
  playbackSpeed: z.number().min(0.25).max(3).optional(),
  timezone: z.string().max(64).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone").optional(),
  notifyCommunity: z.boolean().optional(),
  notifyMentions: z.boolean().optional(),
  notifyEpisodes: z.boolean().optional(),
  notifyAnnouncements: z.boolean().optional(),
  notifyFollows: z.boolean().optional(),
  emailNotifications: z.boolean().optional(),
  defaultSubtitleLanguageId: z.number().int().positive().nullable().optional(),
  density: z.enum(["comfortable", "compact"]).optional(),
});

export async function PATCH(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const map: Record<string, string> = {
      rememberServer: "remember_server",
      rememberLanguage: "remember_language",
      defaultAudioLanguageId: "default_audio_language_id",
      defaultQuality: "default_quality",
      autoNext: "auto_next",
      skipIntro: "skip_intro",
      skipOutro: "skip_outro",
      playbackSpeed: "playback_speed",
      timezone: "timezone",
      notifyCommunity: "notify_community",
      notifyMentions: "notify_mentions",
      notifyEpisodes: "notify_episodes",
      notifyAnnouncements: "notify_announcements",
      notifyFollows: "notify_follows",
      emailNotifications: "email_notifications",
      defaultSubtitleLanguageId: "default_subtitle_language_id",
      density: "density",
    };

    const row: Record<string, unknown> = { user_id: userId };
    for (const [k, col] of Object.entries(map)) {
      const v = (body as Record<string, unknown>)[k];
      if (v !== undefined) row[col] = v;
    }

    // Turning "remember" off also forgets what was remembered, so a stale value can never be applied later.
    if (body.rememberServer === false) row.last_server_id = null;
    if (body.rememberLanguage === false) {
      row.last_audio_language_id = null;
      row.last_audio_kind = null;
      row.last_subtitle_language_id = null;
    }

    const { error } = await sb.from("user_preferences").upsert(row, { onConflict: "user_id" });
    if (error) return json({ error: "save_failed", message: "Couldn’t save your preferences." }, 500);
    return json({ ok: true });
  });
}
