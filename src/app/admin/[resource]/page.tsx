import Link from "next/link";
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, X } from "lucide-react";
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

  const cell = (v: unknown) => {
    if (v === true) return <span className="inline-flex items-center gap-1 rounded-full bg-lime-400/10 px-2 py-0.5 text-xs font-bold text-lime-400"><span className="h-1.5 w-1.5 rounded-full bg-lime-400" aria-hidden />Yes</span>;
    if (v === false) return <span className="inline-flex items-center gap-1 rounded-full bg-ink-700 px-2 py-0.5 text-xs font-bold text-muted"><span className="h-1.5 w-1.5 rounded-full bg-muted" aria-hidden />No</span>;
    return fmtCell(v);
  };

  return (
    <div className="grid gap-5">
      <div className="panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <p className="eyebrow">KEY ID · Manage</p>
          <h1 className="mt-1 flex items-center gap-3 text-2xl font-extrabold sm:text-3xl">{r.label}<span className="rounded-full bg-ink-700 px-2.5 py-0.5 text-sm font-bold text-muted tabular-nums">{(count ?? 0).toLocaleString()}</span></h1>
          {r.hint && <p className="mt-1 max-w-2xl text-sm text-muted">{r.hint}</p>}
        </div>
        {r.canCreate && <Link href={`/admin/${r.key}/new`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-4 py-2.5 text-sm font-bold text-on-accent transition hover:bg-lime-300"><Plus size={16} aria-hidden /> New {r.singular}</Link>}
      </div>
      {r.searchCol && (
        <form role="search" className="flex flex-wrap gap-2">
          <label className="relative" htmlFor="aq"><span className="sr-only">Search</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input id="aq" name="q" defaultValue={q} placeholder={`Search by ${r.searchCol.replaceAll("_", " ")}…`} className="h-11 w-72 max-w-full rounded-xl border border-line bg-ink-850 pl-9 pr-3 text-sm" />
          </label>
          <button className="h-11 rounded-xl border border-line px-4 text-sm font-semibold transition hover:border-lime-400/60">Search</button>
          {q && <Link href={`/admin/${r.key}`} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-muted hover:text-fg"><X size={14} aria-hidden /> Clear</Link>}
        </form>
      )}
      {error ? <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm">Couldn’t load this list.</p> : (data ?? []).length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-line-strong p-10 text-center">
          <p className="text-sm text-muted">{q ? `Nothing matches “${q}”.` : "Nothing here yet."}</p>
          {r.canCreate && !q && <Link href={`/admin/${r.key}/new`} className="inline-flex items-center gap-2 rounded-xl border border-lime-400/40 px-4 py-2 text-sm font-semibold text-lime-300 hover:bg-lime-400/10"><Plus size={15} aria-hidden /> Add the first {r.singular}</Link>}
        </div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-ink-900/60 text-[11px] uppercase tracking-[0.14em] text-muted"><tr>{r.listCols.map((c) => <th key={c} scope="col" className="px-4 py-3 font-bold">{c.replaceAll("_", " ")}</th>)}<th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-line">
              {(data ?? []).map((row) => {
                const id = String((row as Record<string, unknown>)[r.pk]);
                const editHref = `/admin/${r.key}/${encodeURIComponent(id)}`;
                return (
                  <tr key={id} className="transition hover:bg-lime-400/[0.04]">
                    {r.listCols.map((c, i) => <td key={c} className={`max-w-[18rem] truncate px-4 py-3 ${i === 0 ? "font-semibold" : "text-fg/85"}`}>{i === 0 ? <Link href={editHref} className="hover:text-lime-300">{cell((row as Record<string, unknown>)[c])}</Link> : cell((row as Record<string, unknown>)[c])}</td>)}
                    <td className="px-4 py-3 text-right"><Link href={editHref} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-lime-400 transition hover:border-lime-400/60"><Pencil size={12} aria-hidden /> Edit</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href(page - 1)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:border-lime-400/60"><ChevronLeft size={15} aria-hidden /> Previous</Link> : <span />}
          <span className="text-muted">Page <span className="font-bold text-fg">{page}</span> of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 hover:border-lime-400/60">Next <ChevronRight size={15} aria-hidden /></Link> : <span />}
        </nav>
      )}
    </div>
  );
}
