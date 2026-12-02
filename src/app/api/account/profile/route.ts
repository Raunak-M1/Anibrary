import { z } from "zod";
import { json } from "@/lib/http";
import { suggestAvailable } from "@/lib/auth/session";
import { withUser } from "@/lib/player/api";
import { usernameSchema, visibilitySchema } from "@/lib/validation";

export const runtime = "nodejs";

const Body = z.object({
  displayName: z.string().trim().min(1, "Enter a name").max(50).optional(),
  bio: z.string().trim().max(500).optional(),
  username: usernameSchema.optional(),
  profileVisibility: visibilitySchema.optional(),
  watchlistVisibility: visibilitySchema.optional(),
  activityVisibility: visibilitySchema.optional(),
});

/** Only the columns granted to `authenticated` can change (see RLS migration); status/points/age cannot. */
export async function PATCH(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const patch: Record<string, unknown> = {};
    if (body.displayName !== undefined) patch.display_name = body.displayName;
    if (body.bio !== undefined) patch.bio = body.bio === "" ? null : body.bio;
    if (body.username !== undefined) patch.username = body.username;
    if (body.profileVisibility !== undefined) patch.profile_visibility = body.profileVisibility;
    if (body.watchlistVisibility !== undefined) patch.watchlist_visibility = body.watchlistVisibility;
    if (body.activityVisibility !== undefined) patch.activity_visibility = body.activityVisibility;
    if (Object.keys(patch).length === 0) return json({ ok: true });

    const { error } = await sb.from("profiles").update(patch).eq("id", userId);
    if (error) {
      // The unique index and reserved-name trigger are the real arbiters (race-safe).
      if (error.code === "23505") {
        return json({ error: "username_taken", message: "That username isn’t available.", suggestions: body.username ? await suggestAvailable(body.username) : [] }, 409);
      }
      return json({ error: "save_failed", message: "Couldn’t save your changes." }, 500);
    }
    return json({ ok: true });
  });
}
