import Link from "next/link";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE = 50;
export default async function AdminAudit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwnerPage();
  const page = Math.max(1, Math.min(2000, parseInt((await searchParams).page ?? "1", 10) || 1));
  const { data, count, error } = await createAdminClient().from("admin_audit_logs").select("id,actor,action,entity,entity_id,result,detail,created_at", { count: "exact" }).order("id", { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Audit log</h1>
      <p className="text-sm text-muted">Append-only. Entries cannot be edited or deleted, even by the service role (database triggers).</p>
      {error ? <p role="alert" className="text-sm text-danger">Couldn’t load the log.</p> : (data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">No entries yet.</p> : (
        <div className="overflow-x-auto rounded-xl border border-line"><table className="w-full text-left text-xs">
          <thead className="bg-ink-850 uppercase tracking-wider text-muted"><tr><th className="px-3 py-2">Time</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">Entity</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Detail</th></tr></thead>
          <tbody className="divide-y divide-line">{(data ?? []).map((l) => (
            <tr key={l.id as number}><td className="whitespace-nowrap px-3 py-2">{new Date(l.created_at as string).toLocaleString()}</td><td className="px-3 py-2 font-mono">{l.action as string}</td><td className="px-3 py-2 font-mono">{(l.entity as string | null) ?? "—"}{l.entity_id ? ` · ${String(l.entity_id).slice(0, 8)}` : ""}</td>
              <td className={`px-3 py-2 ${l.result === "success" ? "text-lime-400" : "text-danger"}`}>{l.result as string}</td><td className="max-w-[20rem] truncate px-3 py-2 font-mono text-muted">{JSON.stringify(l.detail)}</td></tr>))}</tbody></table></div>)}
      {pages > 1 && <nav aria-label="Pages" className="flex items-center justify-between text-sm">{page > 1 ? <Link href={`/admin/audit?page=${page - 1}`} className="text-lime-400">← Newer</Link> : <span />}<span className="text-muted">Page {page} of {pages}</span>{page < pages ? <Link href={`/admin/audit?page=${page + 1}`} className="text-lime-400">Older →</Link> : <span />}</nav>}
    </div>
  );
}
