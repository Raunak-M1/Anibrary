import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { WATCH_STATUSES } from "@/lib/validation";

export const runtime = "nodejs";

// Status is automatic; it is only accepted from server-side callers that computed it.
const Upsert = z.object({
  animeId: z.string().uuid(),
  status: z.enum(WATCH_STATUSES).nullable().optional(),
  isFavourite: z.boolean().optional(),
  onlyIfMissing: z.boolean().optional(),
});
const Remove = z.object({ animeId: z.string().uuid() });

export async function POST(req: Request) {
  return withUser(req, Upsert, async ({ userId, body, sb }) => {
    const row: Record<string, unknown> = { user_id: userId, anime_id: body.animeId };
    if (body.status !== undefined) row.status = body.status;
    if (body.isFavourite !== undefined) row.is_favourite = body.isFavourite;
    const { error } = await sb.from("user_watchlists").upsert(row, { onConflict: "user_id,anime_id", ignoreDuplicates: body.onlyIfMissing === true });
    if (error) return json({ error: "save_failed", message: error.code === "23503" ? "That anime no longer exists." : "Couldn\u2019t update your library." }, error.code === "23503" ? 404 : 500);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request) {
  return withUser(req, Remove, async ({ userId, body, sb }) => {
    const { error } = await sb.from("user_watchlists").delete().eq("user_id", userId).eq("anime_id", body.animeId);
    if (error) return json({ error: "save_failed", message: "Couldn\u2019t remove it." }, 500);
    return json({ ok: true });
  });
}
