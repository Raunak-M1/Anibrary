import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { PLAYLIST_LIMIT_MESSAGE, playlistNameSchema } from "@/lib/validation";

export const runtime = "nodejs";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: playlistNameSchema, isPublic: z.boolean().default(false) }),
  z.object({ action: z.literal("update"), id: z.string().uuid(), name: playlistNameSchema.optional(), isPublic: z.boolean().optional() }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
]);

const LIMIT_CODE = "P0001";

/** Custom playlists. The 100-limit and the undeletable default list are enforced by database triggers. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if (body.action === "create") {
      const { data, error } = await sb
        .from("playlists")
        .insert({ user_id: userId, name: body.name, is_public: body.isPublic })
        .select("id")
        .single();
      if (error) {
        if (error.code === LIMIT_CODE && error.message.includes("playlist_limit")) {
          return json({ error: "playlist_limit", message: PLAYLIST_LIMIT_MESSAGE }, 409);
        }
        return json({ error: "save_failed", message: "Couldn\u2019t create that playlist." }, 500);
      }
      return json({ ok: true, id: data.id });
    }

    if (body.action === "update") {
      const patch: Record<string, unknown> = {};
      if (body.name !== undefined) patch.name = body.name;
      if (body.isPublic !== undefined) patch.is_public = body.isPublic;
      if (Object.keys(patch).length === 0) return json({ ok: true });
      const { error } = await sb.from("playlists").update(patch).eq("id", body.id).eq("user_id", userId);
      if (error) return json({ error: "save_failed", message: "Couldn\u2019t save that playlist." }, 500);
      return json({ ok: true });
    }

    const { error } = await sb.from("playlists").delete().eq("id", body.id).eq("user_id", userId);
    if (error) {
      if (error.message.includes("playlist_undeletable")) {
        return json({ error: "undeletable", message: "Watch later can\u2019t be deleted." }, 403);
      }
      return json({ error: "save_failed", message: "Couldn\u2019t delete that playlist." }, 500);
    }
    return json({ ok: true });
  });
}
