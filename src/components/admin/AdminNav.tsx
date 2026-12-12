"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AudioLines, BadgeHelp, CalendarClock, Captions, Clapperboard, Film, FolderTree, Image as ImageIcon, Inbox, Languages, LayoutDashboard,
  LayoutList, Link2, type LucideIcon, Menu, MessagesSquare, Newspaper, Palette, PlaySquare, ScrollText, Search, Server, Settings, Tv, Users, X,
} from "lucide-react";

type Item = { label: string; href: string; icon: LucideIcon };
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Catalogue", items: [
    { label: "Anime", href: "/admin/anime", icon: Tv }, { label: "Seasons", href: "/admin/seasons", icon: FolderTree },
    { label: "Episodes", href: "/admin/episodes", icon: Film }, { label: "Schedule", href: "/admin/schedule", icon: CalendarClock },
    { label: "Mappings", href: "/admin/mappings", icon: Link2 },
  ] },
  { title: "Playback", items: [
    { label: "Servers", href: "/admin/servers", icon: Server }, { label: "Languages", href: "/admin/languages", icon: Languages },
    { label: "Video sources", href: "/admin/sources", icon: PlaySquare }, { label: "Audio tracks", href: "/admin/audio", icon: AudioLines },
    { label: "Subtitles", href: "/admin/subtitles", icon: Captions },
  ] },
  { title: "Site", items: [
    { label: "Banners", href: "/admin/banners", icon: ImageIcon }, { label: "Sections", href: "/admin/sections", icon: LayoutList },
    { label: "Appearance", href: "/admin/appearance", icon: Palette }, { label: "News", href: "/admin/news", icon: Newspaper },
    { label: "Guides & FAQ", href: "/admin/guides", icon: BadgeHelp }, { label: "Settings", href: "/admin/settings", icon: Settings },
  ] },
  { title: "People", items: [
    { label: "Users", href: "/admin/users", icon: Users }, { label: "Community", href: "/admin/community", icon: MessagesSquare },
    { label: "Categories", href: "/admin/categories", icon: Clapperboard }, { label: "Requests", href: "/admin/requests", icon: Inbox },
    { label: "Support", href: "/admin/support", icon: BadgeHelp },
  ] },
  { title: "Security", items: [{ label: "Audit log", href: "/admin/audit", icon: ScrollText }] },
];

/** Sidebar navigation for KEY ID: icons, current-page highlight, quick filter, and a slide-in drawer on phones. */
export function AdminNav({ badges = {} }: { badges?: Record<string, number> }) {
  const path = usePathname() ?? "";
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const term = q.trim().toLowerCase();
  const groups = useMemo(() => GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !term || i.label.toLowerCase().includes(term) || g.title.toLowerCase().includes(term)) })).filter((g) => g.items.length), [term]);
  const isOn = (href: string) => path === href || path.startsWith(`${href}/`);

  const link = (i: Item) => {
    const on = isOn(i.href);
    const Icon = i.icon;
    const n = badges[i.href];
    return (
      <Link key={i.href} href={i.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined}
        className={`group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${on ? "bg-lime-400/12 font-semibold text-lime-300 ring-1 ring-lime-400/30" : "text-muted hover:bg-ink-700/70 hover:text-fg"}`}>
        <Icon size={16} className={on ? "text-lime-400" : "text-muted group-hover:text-fg"} aria-hidden />
        <span className="flex-1 truncate">{i.label}</span>
        {n ? <span className="rounded-full bg-lime-400 px-1.5 text-[10px] font-extrabold text-on-accent">{n > 99 ? "99+" : n}</span> : null}
      </Link>
    );
  };

  const body = (
    <>
      <label className="relative block">
        <span className="sr-only">Filter menu</span>
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to…" className="h-9 w-full rounded-lg border border-line bg-ink-900/80 pl-9 pr-3 text-sm" />
      </label>
      <nav aria-label="Admin" className="mt-3 grid gap-0.5">
        {!term && (
          <Link href="/admin" onClick={() => setOpen(false)} aria-current={path === "/admin" ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${path === "/admin" ? "bg-lime-400/12 font-semibold text-lime-300 ring-1 ring-lime-400/30" : "text-muted hover:bg-ink-700/70 hover:text-fg"}`}>
            <LayoutDashboard size={16} className={path === "/admin" ? "text-lime-400" : ""} aria-hidden /> Dashboard
          </Link>
        )}
        {groups.map((g) => (
          <div key={g.title} className="mt-3">
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-muted/80">{g.title}</p>
            {g.items.map(link)}
          </div>
        ))}
        {groups.length === 0 && <p className="px-3 py-4 text-sm text-muted">No match.</p>}
      </nav>
    </>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm lg:hidden" aria-expanded={open} aria-controls="admin-drawer">
        <Menu size={16} aria-hidden /> Menu
      </button>
      <div className="hidden lg:block">{body}</div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div id="admin-drawer" className="absolute inset-y-0 left-0 w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-ink-900 p-4">
            <div className="mb-3 flex items-center justify-between"><p className="text-sm font-extrabold tracking-[0.25em] text-lime-400">KEY ID</p>
              <button type="button" onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg border border-line" aria-label="Close menu"><X size={16} aria-hidden /></button></div>
            {body}
          </div>
        </div>
      )}
    </>
  );
}
