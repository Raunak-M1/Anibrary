import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const Body = z.object({ password: z.string().min(1).max(256), confirm: z.literal("DELETE") });

/** Permanently deletes the account. Requires the current password. Related rows cascade (see schema). */
export async function DELETE(req: Request) {
  return withUser(req, Body, async ({ userId, email, body, sb }) => {
    if (!email) return json({ error: "no_email" }, 400);
    const { error: reauth } = await sb.auth.signInWithPassword({ email, password: body.password });
    if (reauth) return json({ error: "wrong_password", message: "That password is incorrect." }, 403);
    const { error } = await createAdminClient().auth.admin.deleteUser(userId);
    if (error) return json({ error: "delete_failed", message: "Couldn’t delete the account. Contact support." }, 500);
    await sb.auth.signOut().catch(() => undefined);
    return json({ ok: true });
  });
}
