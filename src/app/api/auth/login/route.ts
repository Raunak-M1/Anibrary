import { notify } from "@/lib/notify";
import { cookies } from "next/headers";
import { z } from "zod";
import { ownerConfigFromEnv, supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { PENDING_COOKIE, cookieOpts, ownerDeps } from "@/lib/owner/runtime";
import { LIMITS, hashIp, isOwnerIdentifier, startOwnerLogin } from "@/lib/owner/service.ts";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const Body = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(256),
});

const GENERIC = { error: "invalid_credentials", message: "Incorrect username or password." };
const USER_LIMIT = { windowMs: 15 * 60_000, max: 10 };

/**
 * The single login endpoint behind the common /login page.
 *  - Identifier matches the Owner email → independent KEY ID flow (password, then TOTP). No Supabase.
 *  - Anything else → Supabase Auth (username + password). Supabase is never used for the Owner.
 * Responses for wrong user / wrong password / unknown account are identical.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json(GENERIC, 400);
  const { identifier, password } = parsed.data;
  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent") ?? "";

  // ── Owner path ────────────────────────────────────────────────────────────
  const ownerCfg = ownerConfigFromEnv();
  if (isOwnerIdentifier(ownerCfg, identifier)) {
    if (!supabaseConfigured()) {
      return json({ error: "setup_required", message: "Owner login needs the database configured (SUPABASE_SERVICE_ROLE_KEY) so sessions and audit logs can be recorded." }, 503);
    }
    const r = await startOwnerLogin(ownerDeps(), { identifier, password }, { ip, userAgent }).catch(() => null);
    if (!r) return json({ error: "server_error", message: "Sign-in is temporarily unavailable." }, 503);
    if (r.status === "rate_limited") return json({ error: "rate_limited", message: "Too many attempts. Try again in a few minutes." }, 429);
    if (r.status !== "mfa") return json(GENERIC, 401);
    (await cookies()).set(PENDING_COOKIE, r.pendingToken, cookieOpts(LIMITS.pendingTtlSec));
    return json({ ok: true, next: "mfa" });
  }

  // ── Normal user path (Supabase Auth) ──────────────────────────────────────
  if (!supabaseConfigured()) {
    return json({ error: "setup_required", message: "Accounts are not available yet: Supabase is not configured on this deployment." }, 503);
  }
  const isEmail = identifier.includes("@");
  if (!isEmail && !/^[A-Za-z0-9_]{3,20}$/.test(identifier)) return json(GENERIC, 401);
  const admin = createAdminClient();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const ipHash = hashIp(key, ip);

  const { count } = await admin.from("login_events").select("id", { count: "exact", head: true })
    .eq("subject_type", "user").eq("success", false).eq("ip_hash", ipHash)
    .gte("created_at", new Date(Date.now() - USER_LIMIT.windowMs).toISOString());
  if ((count ?? 0) >= USER_LIMIT.max) return json({ error: "rate_limited", message: "Too many attempts. Try again in a few minutes." }, 429);

  const log = (success: boolean, reason: string, subjectId: string | null) =>
    admin.from("login_events").insert({ subject_type: "user", subject_id: subjectId, success, reason, ip_hash: ipHash, user_agent: userAgent.slice(0, 300) });

  // Resolve the identifier to an auth email on the server only. The email is never returned to the browser.
  let profile: { id: string; status: string } | null = null;
  let email: string | undefined;
  if (isEmail) {
    email = identifier.toLowerCase();
  } else {
    const { data } = await admin.from("profiles").select("id,status").eq("username", identifier).maybeSingle();
    profile = (data as { id: string; status: string } | null) ?? null;
    const { data: authUser } = profile ? await admin.auth.admin.getUserById(profile.id) : { data: null };
    email = authUser?.user?.email;
  }

  const supabase = await createUserClient();
  // Unknown identifier: still make a sign-in call against a non-existent address so timing is similar.
  const { data: signed, error } = await supabase.auth.signInWithPassword({ email: email ?? "nobody@invalid.example", password });
  if (isEmail && !error && signed?.user) {
    const { data } = await admin.from("profiles").select("id,status").eq("id", signed.user.id).maybeSingle();
    profile = (data as { id: string; status: string } | null) ?? null;
  }
  if (error || !profile || !email) {
    if (!error) await supabase.auth.signOut();
    await log(false, "bad_credentials", (profile?.id as string | undefined) ?? null);
    return json(GENERIC, 401);
  }
  if (profile.status !== "active") {
    await supabase.auth.signOut();
    await log(false, `account_${profile.status}`, profile.id as string);
    return json({ error: "account_unavailable", message: "This account is unavailable. Contact support." }, 403);
  }
  await log(true, "ok", profile.id as string);
  await notify(profile.id as string, { type: "security", title: "New sign-in to your account", body: userAgent.slice(0, 120) || undefined, link: "/settings/security" });
  return json({ ok: true, next: "home" });
}
