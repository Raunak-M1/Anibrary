import { isAuthorizedCron } from "@/lib/cron-auth";
import { emailConfigured, supabaseConfigured } from "@/lib/config";
import { createMailer } from "@/lib/email";
import { json } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PER_RUN = 100;
const WINDOW_MS = 48 * 3600_000; // never email something that is days old
const clean = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 200); // no header/line injection through titles

/**
 * Emails in-app notifications to members who switched "Email notifications" on. Security alerts are never emailed from here.
 * Needs RESEND_API_KEY + EMAIL_FROM; without them it answers 503 and sends nothing. Each row is claimed (emailed_at set) before sending,
 * so two overlapping runs cannot send twice; a failed send is not retried (no spam loops).
 */
async function run(req: Request) {
  if (!isAuthorizedCron(req.headers.get("authorization"), process.env.CRON_SECRET)) return json({ error: "unauthorized" }, 401);
  if (!supabaseConfigured()) return json({ error: "setup_required" }, 503);
  const mailer = emailConfigured() ? createMailer() : null;
  if (!mailer) return json({ error: "email_not_configured", message: "Set RESEND_API_KEY and EMAIL_FROM." }, 503);

  const db = createAdminClient();
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { data: opted } = await db.from("user_preferences").select("user_id").eq("email_notifications", true).limit(5000);
  const ids = (opted ?? []).map((r) => r.user_id as string);
  if (ids.length === 0) return json({ ok: true, sent: 0 });

  const { data: rows, error } = await db.from("notifications").select("id,user_id,title,body,link")
    .is("emailed_at", null).neq("type", "security").gte("created_at", since).in("user_id", ids).order("created_at").limit(MAX_PER_RUN);
  if (error) return json({ error: "query_failed" }, 500);
  if (!rows || rows.length === 0) return json({ ok: true, sent: 0 });

  const { data: claimed, error: e2 } = await db.from("notifications").update({ emailed_at: new Date().toISOString() })
    .in("id", rows.map((r) => r.id as string)).is("emailed_at", null).select("id");
  if (e2) return json({ error: "claim_failed" }, 500);
  const mine = new Set((claimed ?? []).map((c) => c.id as string));

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
  const emails = new Map<string, string | null>();
  let sent = 0, failed = 0;
  for (const n of rows) {
    if (!mine.has(n.id as string)) continue;
    const uid = n.user_id as string;
    if (!emails.has(uid)) emails.set(uid, (await db.auth.admin.getUserById(uid)).data.user?.email ?? null);
    const to = emails.get(uid);
    if (!to) { failed++; continue; }
    const link = n.link && site ? `\n\nOpen: ${site}${n.link as string}` : "";
    const footer = site ? `\n\n—\nYou get this because email notifications are on. Change it: ${site}/settings/notifications` : "";
    try { await mailer.send(to, clean(n.title as string), `${(n.body as string | null) ?? (n.title as string)}${link}${footer}`); sent++; } catch { failed++; }
  }
  return json({ ok: true, sent, failed });
}
export const GET = run;
export const POST = run;
