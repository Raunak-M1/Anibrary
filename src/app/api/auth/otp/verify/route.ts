import { z } from "zod";
import { supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { isOwnerEmail } from "@/lib/auth/session";
import { createLimiter } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { emailSchema, otpSchema } from "@/lib/validation";

export const runtime = "nodejs";

const Body = z.object({ email: emailSchema, token: otpSchema });
const attempts = createLimiter({ windowMs: 10 * 60_000, max: 5 }); // OTP attempt limit per (ip, email)
const FAIL = { error: "invalid_code", message: "That code is invalid or has expired. Request a new one." };

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_code", message: "Enter the 6-digit code." }, 400);
  if (!supabaseConfigured()) return json({ error: "setup_required", message: "Accounts aren’t available yet." }, 503);
  const { email, token } = parsed.data;

  const key = `${clientIp(req)}:${email}`;
  if (!attempts.hit(key).ok) return json({ error: "rate_limited", message: "Too many incorrect attempts. Request a new code in a few minutes." }, 429);
  if (isOwnerEmail(email)) return json(FAIL, 401); // Owner has no Supabase identity

  const sb = await createUserClient();
  const { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user) return json(FAIL, 401);
  attempts.reset(key);

  const { data: profile } = await createAdminClient().from("profiles").select("id,status").eq("id", data.user.id).maybeSingle();
  if (profile && profile.status !== "active") {
    await sb.auth.signOut();
    return json({ error: "account_unavailable", message: "This account is unavailable. Contact support." }, 403);
  }
  await createAdminClient().from("login_events").insert({
    subject_type: "user", subject_id: data.user.id, success: true, reason: "otp_login", user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
  });
  return json({ ok: true, hasProfile: !!profile });
}
