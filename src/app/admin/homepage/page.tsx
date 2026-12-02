import { redirect } from "next/navigation";
import { requireOwnerPage } from "@/lib/owner/runtime";

/** Alias: the homepage is edited through its sections (and banners). */
export default async function HomepageAlias() { await requireOwnerPage(); redirect("/admin/sections"); }
