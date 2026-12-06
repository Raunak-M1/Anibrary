import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { progressUpdate } from "@/lib/player/selection.ts";
import { syncAnimeStatus } from "@/lib/player/status";

export const runtime = "nodejs";

const Body = z.object({ episodeId: z.string().uuid(), position: z.number().finite().min(0).max(86_400), duration: z.number().finite().positive().max(86_400).nullable(), ended: z.boolean().optional() });

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const u = progressUpdate(body.position, body.duration, body.ended === true);
    if (!u) return json({ ok: true, saved: false }); // nothing real to record (e.g. playback hasn't started)
    const row: Record<string, unknown> = {
      user_id: userId, episode_id: body.episodeId, position_seconds: u.position, duration_seconds: u.duration, updated_at: new Date().toISOString(),
    };
    // Only ever set completed = true; re-watching part of a finished episode must not un-watch it.
    if (u.completed) row.completed = true;
    const { error } = await sb.from("watch_progress").upsert(row, { onConflict: "user_id,episode_id" });
    if (error) return json({ error: "save_failed" }, 500);
    // The anime-level status is automatic, so it is refreshed whenever an episode is completed.
    if (u.completed) await syncAnimeStatus(sb, userId, body.episodeId);
    return json({ ok: true, saved: true });
  });
}
