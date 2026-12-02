import { TAGS, bust } from "@/lib/cache";
import { z } from "zod";
import { audit } from "@/lib/admin/audit";
import { withOwner } from "@/lib/admin/guard";
import { resourceByKey, validateValues } from "@/lib/admin/resources";
import { json } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const Body = z.discriminatedUnion("op", [
  z.object({ op: z.literal("create"), values: z.record(z.string(), z.unknown()) }),
  z.object({ op: z.literal("update"), id: z.union([z.string().min(1).max(64), z.number().int()]), values: z.record(z.string(), z.unknown()) }),
  z.object({ op: z.literal("delete"), id: z.union([z.string().min(1).max(64), z.number().int()]) }),
]);

export async function POST(req: Request, ctx: { params: Promise<{ resource: string }> }) {
  return withOwner(req, Body, async ({ owner, body }) => {
    const r = resourceByKey((await ctx.params).resource);
    if (!r) return json({ error: "not_found" }, 404);
    const db = createAdminClient();
    const action = `${r.key}.${body.op}`;

    if (body.op === "delete") {
      if (!r.canDelete) return json({ error: "forbidden", message: "This item can’t be deleted." }, 403);
      const { error } = await db.from(r.table).delete().eq(r.pk, body.id);
      await audit(owner, { action, entity: r.table, entityId: String(body.id), result: error ? "error" : "success" });
      if (!error) bust(TAGS.catalog);
    return error ? json({ error: "delete_failed", message: "Couldn’t delete. Other records may depend on it." }, 409) : json({ ok: true });
    }

    if (body.op === "create" && !r.canCreate) return json({ error: "forbidden", message: "New items can’t be created here." }, 403);
    const v = validateValues(r, body.op, body.values);
    if (!v.ok) return json({ error: "validation", message: v.error }, 422);

    const q = body.op === "create"
      ? db.from(r.table).insert(v.data).select(r.pk).single()
      : db.from(r.table).update(v.data).eq(r.pk, body.id).select(r.pk).single();
    const { data, error } = await q;
    const fields = Object.keys(v.data);
    if (error || !data) {
      await audit(owner, { action, entity: r.table, entityId: body.op === "update" ? String(body.id) : undefined, result: "error", detail: { fields, code: error?.code ?? null } });
      const msg = error?.code === "23505" ? "That value already exists (duplicate slug, number or pair)." : error?.code === "23503" ? "A referenced ID doesn’t exist." : error?.code === "23514" ? "A value breaks a database rule (check dates, timestamps and formats)." : "Couldn’t save.";
      return json({ error: "save_failed", message: msg }, error?.code?.startsWith("23") ? 409 : 500);
    }
    const id = String((data as unknown as Record<string, unknown>)[r.pk]);
    await audit(owner, { action, entity: r.table, entityId: id, result: "success", detail: { fields } });
    bust(TAGS.catalog);
    return json({ ok: true, id });
  });
}
