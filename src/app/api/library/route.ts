import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { WATCH_STATUSES } from "@/lib/validation";

export const runtime = "nodejs";

const Upsert = z.object({ animeId: z.string().uuid(), status: z.enum(WATCH_STATUSES), isFavourite: z.boolean().optional(), onlyIfMissing: z.boolean().optional() });
const Remove = z.object({ animeId: z.string().uuid() });

/** Add or move an anime in the signed-in user's library. user_id comes from the verified session; RLS re-checks it. */
export async function POST(req: Request) {
  return withUser(req, Upsert, async ({ userId, body, sb }) => {
    const row: Record<string, unknown> = { user_id: userId, anime_id: body.animeId, status: body.status };
    if (body.isFavourite !== undefined) row.is_favourite = body.isFavourite;
    const { error } = await sb.from("user_watchlists").upsert(row, { onConflict: "user_id,anime_id", ignoreDuplicates: body.onlyIfMissing === true }); // card shortcut never changes an existing status
    if (error) return json({ error: "save_failed", message: error.code === "23503" ? "That anime no longer exists." : "Couldn’t update your library." }, error.code === "23503" ? 404 : 500);
    return json({ ok: true });
  });
}

export async function DELETE(req: Request) {
  return withUser(req, Remove, async ({ userId, body, sb }) => {
    const { error } = await sb.from("user_watchlists").delete().eq("user_id", userId).eq("anime_id", body.animeId);
    if (error) return json({ error: "save_failed", message: "Couldn’t remove it." }, 500);
    return json({ ok: true });
  });
}
