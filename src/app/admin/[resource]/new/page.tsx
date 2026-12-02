import { notFound } from "next/navigation";
import { ResourceForm } from "@/components/admin/ResourceForm";
import { emptyValues, resourceByKey } from "@/lib/admin/resources";
import { toClientFields } from "@/lib/admin/view";
import { requireOwnerPage } from "@/lib/owner/runtime";

export default async function NewResource({ params }: { params: Promise<{ resource: string }> }) {
  await requireOwnerPage();
  const r = resourceByKey((await params).resource);
  if (!r || !r.canCreate) notFound();
  const init = emptyValues(r);
  for (const f of r.fields) if (f.type === "textlist" || f.type === "numlist") init[f.name] = "";
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">New {r.singular}</h1>
      {r.hint && <p className="text-sm text-muted">{r.hint}</p>}
      <ResourceForm resource={r.key} fields={toClientFields(r.fields)} initial={init} backHref={`/admin/${r.key}`} />
    </div>
  );
}
