import { StatusSelect } from "@/components/admin/AdminActions";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function AdminRequests() {
  await requireOwnerPage();
  const { data, error } = await createAdminClient().from("anime_requests").select("id,title,notes,status,created_at").order("created_at", { ascending: false }).limit(100);
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Anime requests</h1>
      {error ? <p role="alert" className="text-sm text-danger">Couldn’t load requests.</p> : (data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">No requests yet.</p> : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-ink-850">
          {(data ?? []).map((r) => (
            <li key={r.id as string} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0"><p className="font-medium">{r.title as string}</p>{r.notes && <p className="text-xs text-muted">{r.notes as string}</p>}</div>
              <StatusSelect action="request.set" idKey="requestId" id={r.id as string} current={r.status as string} options={["pending", "approved", "rejected", "added"]} />
            </li>))}
        </ul>)}
    </div>
  );
}
