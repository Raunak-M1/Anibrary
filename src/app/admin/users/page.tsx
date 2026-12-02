import { UserStatusControl } from "@/components/admin/AdminActions";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwnerPage();
  const q = ((await searchParams).q ?? "").trim().slice(0, 40).replace(/[%,()*]/g, " ");
  let query = createAdminClient().from("profiles").select("id,username,display_name,status,status_reason,created_at").order("created_at", { ascending: false }).limit(50);
  if (q) query = query.ilike("username", `%${q}%`);
  const { data, error } = await query;
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Users</h1>
      <p className="text-sm text-muted">Emails are not shown here. Suspended users can browse but not post; banned users cannot sign in.</p>
      <form role="search" className="flex gap-2"><label className="sr-only" htmlFor="uq">Search username</label><input id="uq" name="q" defaultValue={q} placeholder="Search username…" className="h-10 w-64 rounded-lg border border-line bg-ink-850 px-3 text-sm" /><button className="h-10 rounded-lg border border-line px-4 text-sm">Search</button></form>
      {error ? <p role="alert" className="text-sm text-danger">Couldn’t load users.</p> : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-ink-850">
          {(data ?? []).map((u) => (
            <li key={u.id as string} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0"><p className="font-medium">{u.display_name as string} <span className="text-xs text-muted">@{u.username as string}</span></p>
                <p className="text-xs text-muted">joined {new Date(u.created_at as string).toLocaleDateString()} · <span className={u.status === "active" ? "text-lime-400" : "text-danger"}>{u.status as string}</span>{u.status_reason ? ` · ${u.status_reason}` : ""}</p></div>
              <UserStatusControl userId={u.id as string} current={u.status as string} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
