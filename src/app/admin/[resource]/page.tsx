import Link from "next/link";
import { notFound } from "next/navigation";
import { resourceByKey } from "@/lib/admin/resources";
import { fmtCell } from "@/lib/admin/view";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE = 25;
export default async function ResourceList({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwnerPage();
  const r = resourceByKey((await params).resource);
  if (!r) notFound();
  const sp = await searchParams;
  const page = Math.max(1, Math.min(1000, parseInt(sp.page ?? "1", 10) || 1));
  const q = (sp.q ?? "").trim().slice(0, 80).replace(/[%,()*]/g, " ");

  let query = createAdminClient().from(r.table).select("*", { count: "exact" }).order(r.orderBy, { ascending: !!r.orderAsc }).range((page - 1) * PAGE, page * PAGE - 1);
  if (q && r.searchCol) query = query.ilike(r.searchCol, `%${q}%`);
  const { data, count, error } = await query;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const href = (p: number) => `/admin/${r.key}?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">{r.label}</h1>
        {r.canCreate && <Link href={`/admin/${r.key}/new`} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300">New {r.singular}</Link>}
      </div>
      {r.hint && <p className="text-sm text-muted">{r.hint}</p>}
      {r.searchCol && <form role="search" className="flex gap-2"><label className="sr-only" htmlFor="aq">Search</label><input id="aq" name="q" defaultValue={q} placeholder={`Search ${r.searchCol}…`} className="h-10 w-64 rounded-lg border border-line bg-ink-850 px-3 text-sm" /><button className="h-10 rounded-lg border border-line px-4 text-sm">Search</button></form>}
      {error ? <p role="alert" className="text-sm text-danger">Couldn’t load this list.</p> : (data ?? []).length === 0 ? <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Nothing here yet.</p> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink-850 text-xs uppercase tracking-wider text-muted"><tr>{r.listCols.map((c) => <th key={c} className="px-3 py-2 font-medium">{c.replaceAll("_", " ")}</th>)}<th className="px-3 py-2" /></tr></thead>
            <tbody className="divide-y divide-line">
              {(data ?? []).map((row) => {
                const id = String((row as Record<string, unknown>)[r.pk]);
                return (
                  <tr key={id}>
                    {r.listCols.map((c) => <td key={c} className="max-w-[16rem] truncate px-3 py-2">{fmtCell((row as Record<string, unknown>)[c])}</td>)}
                    <td className="px-3 py-2 text-right"><Link href={`/admin/${r.key}/${encodeURIComponent(id)}`} className="text-lime-400 hover:underline">Edit</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && <nav aria-label="Pages" className="flex items-center justify-between text-sm">{page > 1 ? <Link href={href(page - 1)} className="text-lime-400">← Previous</Link> : <span />}<span className="text-muted">Page {page} of {pages}</span>{page < pages ? <Link href={href(page + 1)} className="text-lime-400">Next →</Link> : <span />}</nav>}
    </div>
  );
}
