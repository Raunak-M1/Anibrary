import Link from "next/link";
import { notFound } from "next/navigation";
import { ResourceForm } from "@/components/admin/ResourceForm";
import { resourceByKey } from "@/lib/admin/resources";
import { rowToForm, toClientFields } from "@/lib/admin/view";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function EditResource({ params }: { params: Promise<{ resource: string; id: string }> }) {
  await requireOwnerPage();
  const { resource, id: rawId } = await params;
  const r = resourceByKey(resource);
  if (!r) notFound();
  const id = decodeURIComponent(rawId);
  const pkVal: string | number = r.pkType === "int" ? Number(id) : id;
  if (r.pkType === "int" && !Number.isInteger(pkVal)) notFound();
  const { data: row } = await createAdminClient().from(r.table).select("*").eq(r.pk, pkVal).maybeSingle();
  if (!row) notFound();
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Edit {r.singular}</h1>
      <p className="font-mono text-xs text-muted">{r.pk}: {id}</p>
      {r.hint && <p className="text-sm text-muted">{r.hint}</p>}
      {r.key === "anime" && <p><Link href={`/admin/links/${id}`} className="text-sm text-lime-400 underline">Artwork upload, genres, tags &amp; related anime →</Link></p>}
      <ResourceForm resource={r.key} fields={toClientFields(r.fields)} initial={rowToForm(r, row as Record<string, unknown>)} id={pkVal} canDelete={r.canDelete} backHref={`/admin/${r.key}`} />
    </div>
  );
}
