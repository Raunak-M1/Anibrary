import Link from "next/link";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function AdminSupport() {
  await requireOwnerPage();
  const { data, error } = await createAdminClient().from("support_tickets").select("id,subject,category,status,updated_at").order("updated_at", { ascending: false }).limit(100);
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Support tickets</h1>
      {error ? <p role="alert" className="text-sm text-danger">Couldn’t load tickets.</p> : (data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-6 text-sm text-muted">No tickets.</p> : (
        <ul className="grid gap-2">{(data ?? []).map((t) => (
          <li key={t.id as string}><Link href={`/admin/support/${t.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm hover:border-lime-400/60"><span className="min-w-0 truncate font-medium">{t.subject as string}</span><span className="shrink-0 text-xs capitalize text-muted">{t.category as string} · {t.status as string}</span></Link></li>))}</ul>)}
    </div>
  );
}
