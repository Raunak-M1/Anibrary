import Link from "next/link";
import { Activity, ArrowRight, CheckCircle2, CircleAlert, Clapperboard, Film, Flag, Image as ImageIcon, Inbox, LifeBuoy, LogIn, type LucideIcon, Plus, PlaySquare, Tv, UserPlus, Users } from "lucide-react";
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
  const total = (days: { count: number }[]) => days.reduce((n, d) => n + d.count, 0);
  const bars = (days: { day: string; count: number }[]) => {
    const max = Math.max(1, ...days.map((d) => d.count));
    return (
      <div className="flex h-28 items-end gap-1" role="img" aria-label={`Last 14 days: ${days.map((d) => d.count).join(", ")}`}>
        {days.map((d) => <div key={d.day} title={`${d.day}: ${d.count}`} className="flex-1 rounded-t-md bg-gradient-to-t from-lime-500/50 to-lime-300/90 transition hover:from-lime-400 hover:to-lime-200" style={{ height: `${Math.max(d.count === 0 ? 3 : 8, (d.count / max) * 100)}%` }} />)}
      </div>
    );
  };

  const stat = (label: string, v: number | null, Icon: LucideIcon, href?: string, tone: "lime" | "teal" | "violet" | "warn" = "lime") => {
    const toneCls = { lime: "bg-lime-400/10 text-lime-400", teal: "bg-teal-glow/10 text-teal-glow", violet: "bg-violet-glow/10 text-violet-glow", warn: "bg-danger/10 text-danger" }[tone];
    const inner = (
      <>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
          <span className={`grid h-8 w-8 place-items-center rounded-lg ${toneCls}`}><Icon size={16} aria-hidden /></span>
        </div>
        <p className="mt-2 text-3xl font-extrabold tabular-nums">{v === null ? "—" : v.toLocaleString()}</p>
      </>
    );
    return href
      ? <Link href={href} className="panel block p-4 transition hover:-translate-y-0.5 hover:border-lime-400/50">{inner}</Link>
      : <div className="panel p-4">{inner}</div>;
  };
  const health = (label: string, ok: boolean, hint: string) => (
    <li className={`flex items-start gap-2.5 rounded-xl p-3 text-sm ring-1 ${ok ? "bg-lime-400/5 ring-lime-400/20" : "bg-danger/5 ring-danger/30"}`}>
      {ok ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-lime-400" aria-hidden /> : <CircleAlert size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden />}
      <span><span className="block font-semibold">{label}</span> <span className="text-xs text-muted">{ok ? "Configured" : hint}</span></span>
    </li>
  );

  const hour = new Date().getUTCHours() + 5.5; // owner is in India; greeting only
  const greet = hour % 24 < 12 ? "Good morning" : hour % 24 < 17 ? "Good afternoon" : "Good evening";
  const attention = [
    { label: "Pending anime requests", n: pendingReq, href: "/admin/requests", icon: Inbox },
    { label: "Open support tickets", n: openTickets, href: "/admin/support", icon: LifeBuoy },
    { label: "Open user reports", n: openReports, href: "/admin/community", icon: Flag },
  ].filter((x) => (x.n ?? 0) > 0);
  const quick: [string, string, LucideIcon][] = [
    ["Add anime", "/admin/anime/new", Tv], ["Add episode", "/admin/episodes/new", Film], ["Add video source", "/admin/sources/new", PlaySquare],
    ["Homepage banners", "/admin/banners", ImageIcon], ["Sections", "/admin/sections", Clapperboard],
  ];

  return (
    <div className="grid gap-6">
      <header className="panel relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-lime-400/10 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-teal-glow/10 blur-3xl" aria-hidden />
        <p className="eyebrow relative">KEY ID · Control room</p>
        <h1 className="display relative mt-2 text-4xl sm:text-5xl">{greet}, Owner</h1>
        <p className="relative mt-2 text-sm text-muted">{attention.length === 0 ? "All clear — nothing is waiting on you right now." : `${attention.length} thing${attention.length > 1 ? "s" : ""} need${attention.length > 1 ? "" : "s"} your attention.`}</p>
        <div className="relative mt-5 flex flex-wrap gap-2">
          {quick.map(([label, href, Icon], i) => (
            <Link key={href} href={href} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${i === 0 ? "bg-lime-400 text-on-accent hover:bg-lime-300" : "border border-line bg-ink-900/60 hover:border-lime-400/50 hover:text-lime-300"}`}>
              {i < 3 ? <Plus size={15} aria-hidden /> : <Icon size={15} aria-hidden />} {label}
            </Link>
          ))}
        </div>
      </header>

      {attention.length > 0 && (
        <section aria-labelledby="attn" className="grid gap-3 sm:grid-cols-3">
          <h2 id="attn" className="sr-only">Needs attention</h2>
          {attention.map(({ label, n, href, icon: Icon }) => (
            <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-lime-400/30 bg-lime-400/[0.06] p-4 transition hover:border-lime-400/60">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-lime-400 text-on-accent"><Icon size={18} aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block text-2xl font-extrabold tabular-nums">{n}</span><span className="text-xs text-muted">{label}</span></span>
              <ArrowRight size={18} className="text-lime-400 transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ))}
        </section>
      )}

      <section aria-labelledby="kpi">
        <h2 id="kpi" className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-muted">At a glance</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {stat("Total users", users, Users, "/admin/users")}{stat("New (7 days)", newUsers, UserPlus, "/admin/users", "teal")}
          {stat("Active viewers (7d)", activeUsers, Activity, undefined, "violet")}{stat("Logins (7 days)", recentLogins, LogIn, undefined, "teal")}
          {stat("Open reports", openReports, Flag, "/admin/community", (openReports ?? 0) > 0 ? "warn" : "lime")}
          {stat("Anime", anime, Tv, "/admin/anime")}{stat("Episodes", episodes, Film, "/admin/episodes", "teal")}
          {stat("Video sources", sources, PlaySquare, "/admin/sources", "violet")}{stat("Pending requests", pendingReq, Inbox, "/admin/requests")}
          {stat("Open tickets", openTickets, LifeBuoy, "/admin/support", (openTickets ?? 0) > 0 ? "warn" : "lime")}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="panel p-5">
          <div className="flex items-baseline justify-between gap-3"><h2 className="font-bold">Sign-ups</h2><p className="text-xs text-muted"><span className="text-lg font-extrabold text-fg">{total(signupDays)}</span> in 14 days</p></div>
          <div className="mt-4">{bars(signupDays)}</div>
        </section>
        <section className="panel p-5">
          <div className="flex items-baseline justify-between gap-3"><h2 className="font-bold">Watching activity</h2><p className="text-xs text-muted"><span className="text-lg font-extrabold text-fg">{total(watchDays)}</span> in 14 days</p></div>
          <div className="mt-4">{bars(watchDays)}</div>
          <p className="mt-2 text-xs text-muted">Counts saved progress updates (capped at 5,000 rows). Not page views: there is no page-view tracking.</p>
        </section>
        <section className="panel p-5"><h2 className="font-bold">Most added to libraries <span className="text-xs font-normal text-muted">· 14 days</span></h2>
          {topAnime.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing yet.</p> : (
            <ol className="mt-3 grid gap-2.5 text-sm">{topAnime.map((a, i) => {
              const max = topAnime[0]?.count || 1;
              return (
                <li key={a.key}>
                  <div className="flex justify-between gap-3"><span className="truncate"><span className="mr-2 font-extrabold text-lime-400">#{i + 1}</span>{a.key}</span><span className="tabular-nums text-muted">{a.count}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-700"><div className="h-full rounded-full bg-lime-400/80" style={{ width: `${(a.count / max) * 100}%` }} /></div>
                </li>
              );
            })}</ol>
          )}
        </section>
        <section className="panel p-5"><h2 className="font-bold">Recent activity</h2>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Newest members</p>
          {(recent.data ?? []).length === 0 ? <p className="mt-1 text-sm text-muted">No members yet.</p> : (
            <ul className="mt-2 grid gap-2 text-sm">{(recent.data ?? []).map((u) => (
              <li key={u.username as string} className="flex items-center gap-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime-400/15 text-xs font-extrabold uppercase text-lime-300" aria-hidden>{String(u.display_name ?? u.username).slice(0, 1)}</span>
                <span className="min-w-0 flex-1 truncate">{u.display_name as string} <span className="text-xs text-muted">@{u.username as string}</span></span>
                <span className="shrink-0 text-xs text-muted">{new Date(u.created_at as string).toLocaleDateString()}</span>
              </li>
            ))}</ul>
          )}
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-muted">Owner actions · <Link href="/admin/audit" className="normal-case tracking-normal text-lime-400 underline">full log</Link></p>
          <ul className="mt-2 grid gap-1.5 text-sm">{(audits.data ?? []).map((a, i) => (
            <li key={i} className="flex items-center justify-between gap-3">
              <span className="truncate">{a.action as string}{a.entity ? <span className="text-muted"> · {a.entity as string}</span> : ""}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${a.result === "success" ? "bg-lime-400/10 text-lime-400" : "bg-danger/10 text-danger"}`}>{a.result as string}</span>
            </li>
          ))}</ul>
        </section>
      </div>

      <section className="panel p-5">
        <h2 className="mb-3 font-bold">System health</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {health("Supabase", supabaseConfigured(), "Set URL, anon key and service key")}
          {health("Owner KEY ID", isConfigured(ownerConfigFromEnv()), "Set OWNER_* variables")}
          {health("Security email", emailConfigured(), "Set RESEND_API_KEY and EMAIL_FROM; owner login fails closed without it")}
        </ul>
        <p className="mt-3 text-xs text-muted">Only configured/not-configured is shown. Secret values are never displayed here.</p>
      </section>
    </div>
  );
}
