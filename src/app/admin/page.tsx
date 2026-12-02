import Link from "next/link";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { bucketByDay, topCounts } from "@/lib/dashboard";
import { emailConfigured, ownerConfigFromEnv, supabaseConfigured } from "@/lib/config";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { isConfigured } from "@/lib/owner/service.ts";
import { createAdminClient } from "@/lib/supabase/admin";

/** The few filter methods the dashboard counts use. Declared locally so the callbacks type-check. */
interface Filterable {
  gte(c: string, v: string): unknown;
  eq(c: string, v: string): unknown;
  in(c: string, v: string[]): unknown;
}
async function count(table: string, filter?: (q: Filterable) => unknown) {
  const base = createAdminClient().from(table).select("*", { count: "exact", head: true });
  const { count: n, error } = await ((filter ? filter(base as unknown as Filterable) : base) as PromiseLike<{ count: number | null; error: unknown }>);
  return error ? null : n ?? 0;
}

export default async function AdminDashboard() {
  await requireOwnerPage(); // Gate #2 — never rely on the layout alone.

  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [users, newUsers, anime, episodes, sources, openReports, recentLogins] = await Promise.all([
    count("profiles"),
    count("profiles", (q) => q.gte("created_at", weekAgo)),
    count("anime"), count("episodes"), count("video_sources"),
    count("user_reports", (q) => q.eq("status", "open")),
    count("login_events", (q) => q.gte("created_at", weekAgo)),
  ]);

  const db = createAdminClient();
  const since14 = new Date(Date.now() - 14 * 864e5).toISOString();
  const [signups, watch, adds, pendingReq, openTickets, audits, recent] = await Promise.all([
    db.from("profiles").select("created_at").gte("created_at", since14).limit(5000),
    db.from("watch_progress").select("user_id,updated_at").gte("updated_at", since14).limit(5000),
    db.from("user_watchlists").select("anime(title)").gte("added_at", since14).limit(5000),
    count("anime_requests", (q) => q.eq("status", "pending")),
    count("support_tickets", (q) => q.in("status", ["open", "pending"])),
    db.from("admin_audit_logs").select("action,entity,result,created_at").order("created_at", { ascending: false }).limit(8),
    db.from("profiles").select("username,display_name,created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  const signupDays = bucketByDay((signups.data ?? []).map((r) => r.created_at as string), 14);
  const watchDays = bucketByDay((watch.data ?? []).map((r) => r.updated_at as string), 14);
  const weekCut = Date.now() - 7 * 864e5;
  const activeUsers = new Set((watch.data ?? []).filter((r) => Date.parse(r.updated_at as string) >= weekCut).map((r) => r.user_id as string)).size;
  const topAnime = topCounts((adds.data ?? []).map((r) => (r.anime as unknown as { title: string } | null)?.title ?? "").filter(Boolean), 5);
  const bars = (days: { day: string; count: number }[]) => {
    const max = Math.max(1, ...days.map((d) => d.count));
    return <div className="flex h-24 items-end gap-1" role="img" aria-label={`Last 14 days: ${days.map((d) => d.count).join(", ")}`}>{days.map((d) => <div key={d.day} title={`${d.day}: ${d.count}`} className="flex-1 rounded-t bg-lime-400/70" style={{ height: `${Math.max(d.count === 0 ? 2 : 6, (d.count / max) * 100)}%` }} />)}</div>;
  };

  const stat = (label: string, v: number | null) => (
    <div className="rounded-2xl border border-line bg-ink-850 p-4">
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-3xl font-extrabold">{v === null ? "—" : v.toLocaleString()}</p>
    </div>
  );
  const health = (label: string, ok: boolean, hint: string) => (
    <li className="flex items-start gap-2 text-sm">
      {ok ? <CheckCircle2 size={16} className="mt-0.5 text-lime-400" aria-hidden /> : <CircleAlert size={16} className="mt-0.5 text-danger" aria-hidden />}
      <span><span className="font-medium">{label}</span> <span className="text-muted">— {ok ? "configured" : hint}</span></span>
    </li>
  );

  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-extrabold">Dashboard</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stat("Total users", users)}{stat("New (7 days)", newUsers)}{stat("Anime", anime)}{stat("Episodes", episodes)}
        {stat("Video sources", sources)}{stat("Open reports", openReports)}{stat("Login events (7 days)", recentLogins)}
        {stat("Active viewers (7 days)", activeUsers)}{stat("Pending requests", pendingReq)}{stat("Open tickets", openTickets)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-ink-850 p-5"><h2 className="font-bold">Sign-ups, last 14 days</h2><div className="mt-3">{bars(signupDays)}</div></section>
        <section className="rounded-2xl border border-line bg-ink-850 p-5"><h2 className="font-bold">Watching activity, last 14 days</h2><div className="mt-3">{bars(watchDays)}</div><p className="mt-2 text-xs text-muted">Counts saved progress updates (capped at 5,000 rows). Not page views: there is no page-view tracking.</p></section>
        <section className="rounded-2xl border border-line bg-ink-850 p-5"><h2 className="font-bold">Most added to libraries (14 days)</h2>
          {topAnime.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing yet.</p> : <ol className="mt-2 grid gap-1 text-sm">{topAnime.map((a) => <li key={a.key} className="flex justify-between gap-3"><span className="truncate">{a.key}</span><span className="text-muted">{a.count}</span></li>)}</ol>}</section>
        <section className="rounded-2xl border border-line bg-ink-850 p-5"><h2 className="font-bold">Recent activity</h2>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-muted">Newest members</p>
          <ul className="mt-1 text-sm">{(recent.data ?? []).map((u) => <li key={u.username as string}>{u.display_name as string} <span className="text-xs text-muted">@{u.username as string} · {new Date(u.created_at as string).toLocaleDateString()}</span></li>)}</ul>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted">Owner actions · <Link href="/admin/audit" className="normal-case text-lime-400 underline">full log</Link></p>
          <ul className="mt-1 text-sm">{(audits.data ?? []).map((a, i) => <li key={i} className="flex justify-between gap-3"><span className="truncate">{a.action as string}{a.entity ? ` · ${a.entity as string}` : ""}</span><span className={`shrink-0 text-xs ${a.result === "success" ? "text-muted" : "text-danger"}`}>{a.result as string}</span></li>)}</ul></section>
      </div>
      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="mb-3 font-bold">System health</h2>
        <ul className="grid gap-2">
          {health("Supabase", supabaseConfigured(), "set URL, anon key and service key")}
          {health("Owner KEY ID", isConfigured(ownerConfigFromEnv()), "set OWNER_* variables")}
          {health("Security email", emailConfigured(), "set RESEND_API_KEY and EMAIL_FROM; owner login fails closed without it")}
        </ul>
        <p className="mt-3 text-xs text-muted">Only configured/not-configured is shown. Secret values are never displayed here.</p>
      </section>
    </div>
  );
}
