import { z } from "zod";
import { supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { isOwnerEmail } from "@/lib/auth/session";
import { createLimiter } from "@/lib/ratelimit";
import { createUserClient } from "@/lib/supabase/server";
import { emailSchema } from "@/lib/validation";

export const runtime = "nodejs";
const Body = z.object({ email: emailSchema });
const perIp = createLimiter({ windowMs: 10 * 60_000, max: 5 });
const perEmail = createLimiter({ windowMs: 60_000, max: 1 });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_email", message: "Enter a valid email address." }, 400);
  if (!supabaseConfigured()) return json({ error: "setup_required", message: "Accounts aren’t available yet." }, 503);
  const { email } = parsed.data;
  if (!perIp.hit(clientIp(req)).ok) return json({ error: "rate_limited", message: "Too many requests. Try again later." }, 429);
  if (!perEmail.hit(email).ok) return json({ error: "cooldown", message: "Please wait a minute before requesting another email." }, 429);

  // Always the same answer, whether or not the address has an account. The Owner has no Supabase password to reset.
  if (!isOwnerEmail(email)) {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
    const sb = await createUserClient();
    await sb.auth.resetPasswordForEmail(email, { redirectTo: `${site}/auth/callback?next=/reset-password` }).catch(() => undefined);
  }
  return json({ ok: true, message: "If that email has an account, a reset link is on its way." });
}
