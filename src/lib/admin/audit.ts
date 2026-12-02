import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { OwnerIdentity } from "../owner/runtime";

/** Append-only audit record. `detail` must contain field NAMES and ids only — never values that could be secrets. */
export async function audit(owner: OwnerIdentity, a: { action: string; entity?: string; entityId?: string; result: "success" | "denied" | "error"; detail?: Record<string, unknown> }) {
  const { error } = await createAdminClient().from("admin_audit_logs").insert({
    actor: `owner:${owner.ownerId}`, action: a.action, entity: a.entity ?? null, entity_id: a.entityId ?? null, result: a.result, detail: a.detail ?? {},
  });
  if (error) console.error("[audit] write failed:", error.message);
}
