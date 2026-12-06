import { json } from "@/lib/http";
import { isOwnerEmail, suggestAvailable } from "@/lib/auth/session";
import { withUser } from "@/lib/player/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { MIN_AGE, ageFromDob, profileSchema } from "@/lib/validation";

export const runtime = "nodejs";

/**
 * Page 2 of signup. Allowed only for a user who has just verified their email OTP (a verified session),
 * and only once. The user id always comes from that session — never from the request body.
 */
export async function POST(req: Request) {
  return withUser(req, profileSchema, async ({ userId, email, body }) => {
    if (isOwnerEmail(email)) return json({ error: "forbidden" }, 403);
    // Age gate on the server. The date of birth itself is never stored, only the age in years.
    const age = ageFromDob(body.dobYear, body.dobMonth, body.dobDay);
    if (age === null || age < MIN_AGE) {
      return json({ error: "age_restricted", message: `You must be at least ${MIN_AGE} to create an account.` }, 403);
    }
    const admin = createAdminClient();

    const { data: existing } = await admin.from("profiles").select("id").eq("id", userId).maybeSingle();
    if (existing) return json({ error: "profile_exists", message: "Your profile is already set up." }, 409);

    const taken = async () => json({ error: "username_taken", message: "That username was just taken.", suggestions: await suggestAvailable(body.username) }, 409);
    const { data: free, error: rpcErr } = await admin.rpc("username_available", { candidate: body.username });
    if (rpcErr) return json({ error: "server_error" }, 500);
    if (!free) return taken();

    // Password is hashed by Supabase Auth; this app never sees or stores it afterwards.
    const { error: pwErr } = await admin.auth.admin.updateUserById(userId, { password: body.password });
    if (pwErr) return json({ error: "password_rejected", message: "That password was rejected. Try a longer or less common one." }, 400);

    // The unique index (citext) decides races between the check above and this insert.
    const { error: insErr } = await admin.from("profiles").insert({ id: userId, username: body.username, display_name: body.name, age });
    if (insErr) {
      if (insErr.code === "23505") return taken();
      return json({ error: "server_error", message: "Couldn’t create your profile. Please try again." }, 500);
    }
    await admin.from("user_roles").insert({ user_id: userId });          // normal-user role only
    await admin.from("user_preferences").insert({ user_id: userId });
    await admin.from("login_events").insert({ subject_type: "user", subject_id: userId, success: true, reason: "signup" });
    return json({ ok: true, redirect: "/?welcome=1" });
  });
}
