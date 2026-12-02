import { cookies } from "next/headers";
import { z } from "zod";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { PENDING_COOKIE, SESSION_COOKIE, cookieOpts, ownerDeps } from "@/lib/owner/runtime";
import { LIMITS, completeOwnerLogin } from "@/lib/owner/service.ts";

export const runtime = "nodejs";

const Body = z.object({ code: z.string().regex(/^\d{6}$/) });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_code", message: "Enter the 6-digit code from your authenticator app." }, 400);

  const jar = await cookies();
  const r = await completeOwnerLogin(
    ownerDeps(),
    { pendingToken: jar.get(PENDING_COOKIE)?.value, code: parsed.data.code },
    { ip: clientIp(req), userAgent: req.headers.get("user-agent") ?? "" },
  ).catch(() => null);

  if (!r) return json({ error: "server_error", message: "Sign-in is temporarily unavailable." }, 503);
  switch (r.status) {
    case "ok":
      jar.delete(PENDING_COOKIE);
      jar.set(SESSION_COOKIE, r.sessionToken, cookieOpts(LIMITS.sessionTtlSec));
      return json({ ok: true, redirect: "/admin" });
    case "rate_limited":
      return json({ error: "rate_limited", message: "Too many attempts. Try again in a few minutes." }, 429);
    case "email_failed":
      return json({ error: "alert_email_failed", message: "Sign-in was blocked because the security notification email could not be sent. Check email configuration." }, 503);
    case "unconfigured":
      return json({ error: "setup_required", message: "Owner authentication is not configured." }, 503);
    default:
      // Expired/missing pending token or wrong code: same answer, so nothing is revealed.
      return json({ error: "invalid_code", message: "That code didn't work. Check the time on your device and try again." }, 401);
  }
}
