import { z } from "zod";
import { supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { isOwnerEmail } from "@/lib/auth/session";
import { createLimiter } from "@/lib/ratelimit";
import { createUserClient } from "@/lib/supabase/server";
import { emailSchema } from "@/lib/validation";

export const runtime = "nodejs";

const Body = z.object({ email: emailSchema, purpose: z.enum(["signup", "login"]) });
const perIp = createLimiter({ windowMs: 10 * 60_000, max: 10 });
const perEmail = createLimiter({ windowMs: 60_000, max: 1 }); // resend cooldown
/** Must match Supabase Auth → Email → "Email OTP expiration". Used only to show the countdown. */
const expiresInSeconds = () => Number(process.env.SUPABASE_OTP_EXPIRY_SECONDS) || 3600;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_email", message: "Enter a valid email address." }, 400);
  if (!supabaseConfigured()) return json({ error: "setup_required", message: "Accounts aren’t available: Supabase isn’t configured on this deployment." }, 503);
  const { email, purpose } = parsed.data;

  if (!perIp.hit(clientIp(req)).ok) return json({ error: "rate_limited", message: "Too many requests. Try again in a few minutes." }, 429);
  const cd = perEmail.hit(`${purpose}:${email}`);
  if (!cd.ok) return json({ error: "cooldown", message: "Please wait before requesting another code.", retryAfterSeconds: Math.ceil(cd.retryAfterMs / 1000) }, 429);

  // The Owner never authenticates through Supabase. Answer identically (no leak) but send nothing and create nothing.
  if (isOwnerEmail(email)) return json({ ok: true, expiresInSeconds: expiresInSeconds() });

  const sb = await createUserClient();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: purpose === "signup" } });
  if (error) {
    if (error.status === 429) return json({ error: "rate_limited", message: "Too many codes requested. Try again shortly." }, 429);
    // Login: an unknown email must look exactly like a known one (no account enumeration).
    if (purpose === "signup") return json({ error: "send_failed", message: "We couldn’t send the code. Check the address and try again." }, 502);
  }
  return json({ ok: true, expiresInSeconds: expiresInSeconds() });
}
