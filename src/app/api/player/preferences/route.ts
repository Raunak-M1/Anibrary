import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

// Persists "Remember My Last Server & Language" to the user's profile so it follows them across devices.
const Body = z.object({
  serverId: z.string().uuid().nullable().optional(),
  audioLanguageId: z.number().int().positive().nullable().optional(),
  audioKind: z.enum(["sub", "dub"]).nullable().optional(),
  subtitleLanguageId: z.number().int().positive().nullable().optional(),
  // Playback settings (also editable from the player itself)
  autoNext: z.boolean().optional(),
  skipIntro: z.boolean().optional(),
  skipOutro: z.boolean().optional(),
  playbackSpeed: z.number().min(0.25).max(3).optional(),
});

export async function PUT(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const { data: flags } = await sb.from("user_preferences").select("remember_server,remember_language").eq("user_id", userId).maybeSingle();
    const rememberServer = flags?.remember_server ?? true;
    const rememberLanguage = flags?.remember_language ?? true;

    const row: Record<string, unknown> = { user_id: userId };
    if (rememberServer && body.serverId !== undefined) row.last_server_id = body.serverId;
    if (rememberLanguage) {
      if (body.audioLanguageId !== undefined) row.last_audio_language_id = body.audioLanguageId;
      if (body.audioKind !== undefined) row.last_audio_kind = body.audioKind;
      if (body.subtitleLanguageId !== undefined) row.last_subtitle_language_id = body.subtitleLanguageId;
    }
    if (body.autoNext !== undefined) row.auto_next = body.autoNext;
    if (body.skipIntro !== undefined) row.skip_intro = body.skipIntro;
    if (body.skipOutro !== undefined) row.skip_outro = body.skipOutro;
    if (body.playbackSpeed !== undefined) row.playback_speed = body.playbackSpeed;
    if (Object.keys(row).length === 1) return json({ ok: true, saved: false }); // user turned remembering off

    const { error } = await sb.from("user_preferences").upsert(row, { onConflict: "user_id" });
    if (error) return json({ error: "save_failed" }, 500);
    return json({ ok: true, saved: true });
  });
}
