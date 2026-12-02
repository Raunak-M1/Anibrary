import { notify } from "@/lib/notify";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { resetPasswordSchema } from "@/lib/validation";

export const runtime = "nodejs";

/** Sets a new password for the verified (recovery) session, then signs out every OTHER session. */
export async function POST(req: Request) {
  return withUser(req, resetPasswordSchema, async ({ userId, body, sb }) => {
    const { error } = await sb.auth.updateUser({ password: body.password });
    if (error) return json({ error: "password_rejected", message: "That password was rejected. Try a longer or less common one." }, 400);
    await sb.auth.signOut({ scope: "others" });
    await createAdminClient().from("login_events").insert({ subject_type: "user", subject_id: userId, success: true, reason: "password_reset" });
    await notify(userId, { type: "security", title: "Your password was reset", body: "If this wasn’t you, contact support right away.", link: "/settings/security" });
    return json({ ok: true });
  });
}
