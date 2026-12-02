"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Library, LogIn, LogOut, Menu, Search, Settings, ShieldCheck, User, X } from "lucide-react";
import { Avatar } from "@/components/account/Avatar";

export type Viewer = { kind: "guest" } | { kind: "owner" } | { kind: "user"; username: string; displayName: string; avatarUrl: string | null; unread: number };
interface Props { nav: { href: string; label: string }[]; viewer: Viewer }

export function HeaderClient({ nav, viewer }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [menu]);
  useEffect(() => setMenu(false), [pathname]);

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setBusy(false);
      setOpen(false);
      router.push("/");
      router.refresh();
    }
  }

  const link = (href: string) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${pathname === href ? "text-lime-400" : "text-muted hover:text-fg"}`;

  const account =
    viewer.kind === "guest" ? (
      <Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-lime-400 px-3.5 py-2 text-sm font-semibold text-on-accent transition hover:bg-lime-300">
        <LogIn size={16} aria-hidden /> Login
      </Link>
    ) : (
      <div className="flex items-center gap-2">
        {viewer.kind === "owner" ? (
          <Link href="/admin" className="inline-flex items-center gap-1.5 rounded-lg border border-lime-400/50 bg-lime-400/10 px-3 py-2 text-sm font-semibold text-lime-400">
            <ShieldCheck size={16} aria-hidden /> KEY ID
          </Link>
        ) : (
          <>
            <Link href="/notifications" aria-label={viewer.unread > 0 ? `Notifications, ${viewer.unread} unread` : "Notifications"} className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line text-muted hover:text-fg">
              <Bell size={18} aria-hidden />
              {viewer.unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-lime-400 px-1 text-[10px] font-bold text-on-accent">{viewer.unread > 99 ? "99+" : viewer.unread}</span>}
            </Link>
            <div ref={menuRef} className="relative">
              <button type="button" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} aria-label={`Account menu for ${viewer.username}`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line pl-1 pr-2.5 text-sm text-muted hover:text-fg">
                <Avatar url={viewer.avatarUrl} name={viewer.displayName} size={32} />
                <span className="hidden max-w-28 truncate lg:inline">@{viewer.username}</span>
              </button>
              {menu && (
                <div role="menu" aria-label="Account" className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-ink-900 py-1 shadow-xl">
                  <p className="truncate px-3 py-2 text-xs text-muted">Signed in as <span className="font-semibold text-fg">{viewer.displayName}</span></p>
                  <Link role="menuitem" href={`/profile/${viewer.username}`} className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-ink-800"><User size={16} aria-hidden /> My profile</Link>
                  <Link role="menuitem" href="/library" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-ink-800"><Library size={16} aria-hidden /> My library</Link>
                  <Link role="menuitem" href="/settings/account" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-ink-800"><Settings size={16} aria-hidden /> Settings</Link>
                  <button role="menuitem" type="button" onClick={logout} disabled={busy} className="flex w-full items-center gap-2 border-t border-line px-3 py-2 text-left text-sm text-muted hover:bg-ink-800 hover:text-fg disabled:opacity-50"><LogOut size={16} aria-hidden /> {busy ? "Signing out…" : "Log out"}</button>
                </div>
              )}
            </div>
          </>
        )}
        {viewer.kind === "owner" && (
        <button onClick={logout} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm text-muted transition hover:text-fg disabled:opacity-50">
          <LogOut size={16} aria-hidden /> <span className="hidden sm:inline">{busy ? "Signing out…" : "Log out"}</span>
          <span className="sr-only sm:hidden">Log out</span>
        </button>
        )}
      </div>
    );

  return (
    <>
      <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 md:flex">
        {nav.map((n) => <Link key={n.href} href={n.href} className={link(n.href)} aria-current={pathname === n.href ? "page" : undefined}>{n.label}</Link>)}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <form action="/search" role="search" className={`${searchOpen ? "flex" : "hidden"} items-center md:flex`}>
          <label htmlFor="hdr-q" className="sr-only">Search anime</label>
          <input id="hdr-q" name="q" type="search" placeholder="Search anime…" maxLength={80} autoComplete="off"
            className="h-10 w-44 rounded-lg border border-line bg-ink-850 px-3 text-sm placeholder:text-muted focus:border-lime-400 sm:w-56 lg:w-72" />
        </form>
        <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line text-muted hover:text-fg md:hidden"
          aria-label={searchOpen ? "Close search" : "Open search"} aria-expanded={searchOpen} onClick={() => setSearchOpen((v) => !v)}>
          {searchOpen ? <X size={18} /> : <Search size={18} />}
        </button>
        {account}
        <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line text-muted hover:text-fg md:hidden"
          aria-label="Menu" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((v) => !v)}>
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {open && (
        <nav id="mobile-nav" aria-label="Mobile" className="absolute inset-x-0 top-16 border-b border-line bg-ink-950 p-3 md:hidden">
          <ul className="grid gap-1">
            {nav.map((n) => (
              <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)} className={`block ${link(n.href)} py-3 text-base`}>{n.label}</Link></li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
