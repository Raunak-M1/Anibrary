import { redirect } from "next/navigation";
import { requireOwnerPage } from "@/lib/owner/runtime";

/** Alias for /admin/audit. */
export default async function AuditLogsAlias() { await requireOwnerPage(); redirect("/admin/audit"); }
