import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NotificationActions } from "@/components/account/NotificationActions";
import { LoginRequired } from "@/components/auth/LoginRequired";
import { getMe } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const me = await getMe();
  if (!me) return <LoginRequired feature="your notifications" next="/notifications" />;
  if (!me.profile) redirect("/signup/profile");
  const sb = await createUserClient();
  const { data, error } = await sb.from("notifications").select("id,type,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(50);
  if (error) return <div role="alert" className="mx-auto max-w-md px-4 py-16 text-center">Couldn’t load notifications. <Link href="/notifications" className="underline">Retry</Link></div>;
  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Notifications</h1>
        {unread > 0 && <NotificationActions mode="read_all" />}
      </div>
      {items.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">You’re all caught up.</p>
      ) : (
        <ul className="mt-4 grid gap-2">
          {items.map((n) => (
            <li key={n.id as string} className={`rounded-xl border p-4 ${n.read_at ? "border-line bg-ink-850" : "border-lime-400/40 bg-lime-400/5"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-muted">{n.type as string} · {new Date(n.created_at as string).toLocaleString()}</p>
                  <p className="mt-0.5 font-semibold">{n.link ? <Link href={n.link as string} className="hover:text-lime-400">{n.title as string}</Link> : (n.title as string)}</p>
                  {n.body && <p className="mt-1 text-sm text-muted">{n.body as string}</p>}
                </div>
                <NotificationActions mode="item" id={n.id as string} unread={!n.read_at} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
