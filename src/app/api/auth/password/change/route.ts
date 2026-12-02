import { notify } from "@/lib/notify";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { createLimiter } from "@/lib/ratelimit";
import { changePasswordSchema } from "@/lib/validation";

export const runtime = "nodejs";
const attempts = createLimiter({ windowMs: 15 * 60_000, max: 5 });

export async function POST(req: Request) {
  return withUser(req, changePasswordSchema, async ({ userId, email, body, sb }) => {
    if (!email) return json({ error: "no_email" }, 400);
    if (!attempts.hit(userId).ok) return json({ error: "rate_limited", message: "Too many attempts. Try again later." }, 429);
    // Re-authenticate with the current password before allowing the change.
    const { error: reauth } = await sb.auth.signInWithPassword({ email, password: body.current });
    if (reauth) return json({ error: "wrong_password", message: "Your current password is incorrect." }, 403);
    const { error } = await sb.auth.updateUser({ password: body.next });
    if (error) return json({ error: "password_rejected", message: "That password was rejected. Try a longer or less common one." }, 400);
    await sb.auth.signOut({ scope: "others" });
    attempts.reset(userId);
    await createAdminClient().from("login_events").insert({ subject_type: "user", subject_id: userId, success: true, reason: "password_changed" });
    await notify(userId, { type: "security", title: "Your password was changed", body: "If this wasn’t you, reset your password now and contact support.", link: "/settings/security" });
    return json({ ok: true });
  });
}
