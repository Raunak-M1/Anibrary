import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { AdminLogout } from "./AdminLogout";

export const metadata: Metadata = { title: "KEY ID", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const GROUPS: { title: string; links: [string, string][] }[] = [
  { title: "Catalogue", links: [["Anime", "/admin/anime"], ["Seasons", "/admin/seasons"], ["Episodes", "/admin/episodes"], ["Schedule", "/admin/schedule"], ["Mappings", "/admin/mappings"]] },
  { title: "Playback", links: [["Servers", "/admin/servers"], ["Languages", "/admin/languages"], ["Video sources", "/admin/sources"], ["Audio tracks", "/admin/audio"], ["Subtitles", "/admin/subtitles"]] },
  { title: "Site", links: [["Banners", "/admin/banners"], ["Sections", "/admin/sections"], ["Appearance", "/admin/appearance"], ["News", "/admin/news"], ["Guides & FAQ", "/admin/guides"], ["Settings", "/admin/settings"]] },
  { title: "People", links: [["Users", "/admin/users"], ["Community", "/admin/community"], ["Categories", "/admin/categories"], ["Requests", "/admin/requests"], ["Support", "/admin/support"]] },
  { title: "Security", links: [["Audit log", "/admin/audit"]] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Gate #1. Layouts do not re-run on client-side navigation, so every admin page and
  // action ALSO calls requireOwnerPage()/requireOwnerApi() itself.
  const owner = await requireOwnerPage();
  return (
    <div className="mx-auto grid max-w-[1500px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[14rem_1fr]">
      <aside className="rounded-2xl border border-line bg-ink-850 p-4 lg:sticky lg:top-20 lg:self-start">
        <div className="flex items-center gap-2 rounded-xl border border-lime-400/40 bg-lime-400/10 px-3 py-2" aria-label="Signed in as Owner via KEY ID">
          <ShieldCheck size={18} className="text-lime-400" aria-hidden />
          <div className="leading-tight">
            <p className="text-sm font-extrabold tracking-widest text-lime-400">KEY ID</p>
            <p className="text-[11px] text-muted">Owner · {owner.email}</p>
          </div>
        </div>
        <nav aria-label="Admin" className="mt-4 grid gap-1 text-sm">
          <Link href="/admin" className="rounded-lg px-3 py-2 font-medium hover:bg-ink-700">Dashboard</Link>
          {GROUPS.map((g) => (
            <div key={g.title} className="mt-3"><p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted">{g.title}</p>
              {g.links.map(([label, href]) => <Link key={href} href={href} className="block rounded-lg px-3 py-1.5 text-muted hover:bg-ink-700 hover:text-fg">{label}</Link>)}</div>
          ))}
        </nav>
        <AdminLogout />
      </aside>
      <div>{children}</div>
    </div>
  );
}
