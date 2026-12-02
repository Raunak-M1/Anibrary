import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ReminderButton } from "@/components/account/ReminderButton";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Airing Schedule", description: "Upcoming anime episodes by day." };
export const dynamic = "force-dynamic";

interface Row { id: string; episode_number: number | string; airs_at: string; anime: { slug: string; title: string; poster_url: string | null } | null }

export default async function SchedulePage() {
  if (!supabaseConfigured()) {
    return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Schedule unavailable</h1><p className="mt-2 text-sm text-muted">The database isn’t configured, so there is no schedule to show.</p></div>;
  }
  const me = await getMe().catch(() => null);
  const sb = await createUserClient();
  const now = new Date();
  const from = new Date(now.getTime() - 6 * 3600_000).toISOString();
  const to = new Date(now.getTime() + 8 * 86400_000).toISOString();
  const [{ data, error }, prefs, rem] = await Promise.all([
    sb.from("airing_schedule").select("id,episode_number,airs_at,anime(slug,title,poster_url)").gte("airs_at", from).lte("airs_at", to).order("airs_at"),
    me?.profile ? sb.from("user_preferences").select("timezone").eq("user_id", me.user.id).maybeSingle() : Promise.resolve({ data: null }),
    me?.profile ? sb.from("schedule_reminders").select("schedule_id").eq("user_id", me.user.id) : Promise.resolve({ data: [] }),
  ]);
  if (error) return <div role="alert" className="mx-auto max-w-md px-4 py-16 text-center">Couldn’t load the schedule. <Link href="/schedule" className="underline">Retry</Link></div>;

  let tz = (prefs.data as { timezone?: string } | null)?.timezone ?? "UTC";
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { tz = "UTC"; }
  const reminded = new Set(((rem.data ?? []) as { schedule_id: string }[]).map((r) => r.schedule_id));
  const dayFmt = new Intl.DateTimeFormat("en", { timeZone: tz, weekday: "long", month: "short", day: "numeric" });
  const timeFmt = new Intl.DateTimeFormat("en", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });

  const days = new Map<string, Row[]>();
  for (const r of ((data ?? []) as unknown as Row[]).filter((x) => x.anime)) {
    const k = dayFmt.format(new Date(r.airs_at));
    days.set(k, [...(days.get(k) ?? []), r]);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Airing Schedule</h1>
      <p className="mt-1 text-sm text-muted">Times shown in <strong>{tz}</strong>.{me?.profile ? <> Change it in <Link href="/settings/preferences" className="text-lime-400 underline">Preferences</Link>.</> : " Sign in to choose your timezone and set reminders."}</p>
      {days.size === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">No episodes are scheduled for the coming week. Schedule entries are added by the site owner.</p>
      ) : [...days].map(([day, rows]) => (
        <section key={day} className="mt-6" aria-label={day}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-lime-400">{day}</h2>
          <ul className="grid gap-2">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="relative h-16 w-11 shrink-0 overflow-hidden rounded-md bg-ink-800">
                    {r.anime!.poster_url ? <Image src={r.anime!.poster_url} alt="" fill sizes="44px" className="object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[9px] font-semibold uppercase text-muted/70" aria-hidden>No art</span>}
                  </span>
                  <div className="min-w-0">
                    <Link href={`/anime/${r.anime!.slug}`} className="font-medium hover:text-lime-400">{r.anime!.title}</Link>
                    <p className="text-xs text-muted">Episode {Number(r.episode_number)} · {timeFmt.format(new Date(r.airs_at))}{new Date(r.airs_at) < now ? " · aired" : ""}</p>
                  </div>
                </div>
                {new Date(r.airs_at) > now && <ReminderButton scheduleId={r.id} on={reminded.has(r.id)} signedIn={!!me?.profile} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-8 text-xs text-muted">Reminders are stored on your account and delivered as a notification after the episode has aired.</p>
    </div>
  );
}
