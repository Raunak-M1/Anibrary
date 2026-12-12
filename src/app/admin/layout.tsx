import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { AdminNav } from "@/components/admin/AdminNav";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminLogout } from "./AdminLogout";

export const metadata: Metadata = { title: "KEY ID", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Small "needs attention" counters for the menu. Any failure just hides the badge. */
async function badgeCounts(): Promise<Record<string, number>> {
  try {
    const db = createAdminClient();
    const c = async (table: string, col: string, vals: string[]) => {
      const { count, error } = await db.from(table).select("*", { count: "exact", head: true }).in(col, vals);
      return error ? 0 : count ?? 0;
    };
    const [req, sup] = await Promise.all([c("anime_requests", "status", ["pending"]), c("support_tickets", "status", ["open", "pending"])]);
    return { "/admin/requests": req, "/admin/support": sup };
  } catch { return {}; }
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Gate #1. Layouts do not re-run on client-side navigation, so every admin page and
  // action ALSO calls requireOwnerPage()/requireOwnerApi() itself.
  const owner = await requireOwnerPage();
  const badges = await badgeCounts();
  return (
    <div className="mx-auto grid max-w-[1500px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[16rem_1fr]">
      <aside className="panel flex flex-col gap-3 p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
        <div className="relative overflow-hidden rounded-xl border border-lime-400/35 bg-gradient-to-br from-lime-400/15 via-lime-400/5 to-transparent px-3 py-3" aria-label="Signed in as Owner via KEY ID">
          <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-lime-400/20 blur-2xl" aria-hidden />
          <div className="relative flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-lime-400 text-on-accent"><ShieldCheck size={18} aria-hidden /></span>
            <div className="min-w-0 leading-tight">
              <p className="text-sm font-extrabold tracking-[0.25em] text-lime-400">KEY ID</p>
              <p className="truncate text-[11px] text-muted">Owner · {owner.email}</p>
            </div>
          </div>
          <p className="relative mt-2 flex items-center gap-1.5 text-[11px] text-lime-300/90"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime-400" aria-hidden /> Secure session active</p>
        </div>
        <div className="flex items-center gap-2 lg:block">
          <AdminNav badges={badges} />
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-muted hover:text-fg lg:mt-4 lg:flex lg:w-full lg:justify-center">
            <ExternalLink size={14} aria-hidden /> View site
          </Link>
        </div>
        <AdminLogout />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
