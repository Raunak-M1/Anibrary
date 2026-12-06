"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  FileText,
  HelpCircle,
  Home,
  Library,
  LogIn,
  Menu,
  MessageSquare,
  Newspaper,
  Plus,
  Search,
  Settings,
  Shield,
  User,
  Users,
  X,
} from "lucide-react";
import { Avatar } from "@/components/account/Avatar";

export type Viewer =
  | { kind: "guest" }
  | { kind: "owner" }
  | { kind: "user"; username: string; displayName: string; avatarUrl: string | null; unread: number };

interface Props {
  brandName: string;
  nav: { href: string; label: string }[];
  drawer: { href: string; label: string }[];
  viewer: Viewer;
}

const ICONS: Record<string, ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>> = {
  Home,
  Library,
  Search,
  Community: Users,
  Account: User,
  News: Newspaper,
  "Share Feedback": MessageSquare,
  "Get help": HelpCircle,
  "Contact us": BookOpen,
  "Privacy policy": Shield,
  "Terms & Conditions": FileText,
};

const bottomItems = ["Home", "Library", "Search", "Community", "Account"];

function activeFor(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/account") return pathname === "/account" || pathname.startsWith("/settings") || pathname.startsWith("/profile");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function pageName(pathname: string) {
  if (pathname === "/") return "Home";
  if (pathname.startsWith("/library")) return "Library";
  if (pathname.startsWith("/search")) return "Search";
  if (pathname.startsWith("/community")) return "Community";
  if (pathname.startsWith("/account") || pathname.startsWith("/settings") || pathname.startsWith("/profile")) return "Account";
  if (pathname.startsWith("/news")) return "News";
  if (pathname.startsWith("/feedback")) return "Feedback";
  if (pathname.startsWith("/privacy")) return "Privacy";
  if (pathname.startsWith("/terms")) return "Terms";
  return "ANIBRARY";
}

export function HeaderClient({ brandName, nav, drawer, viewer }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [userSearchOpen, setUserSearchOpen] = useState(false);
  const [userQuery, setUserQuery] = useState("");
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const current = pageName(pathname);
  const signedIn = viewer.kind === "user";
  const accountHref = signedIn ? `/profile/${viewer.username}` : "/account";

  const mobileNav = useMemo(() => [
    { href: "/", label: "Home" },
    { href: "/library", label: "Library" },
    { href: "/search", label: "Search" },
    { href: "/community", label: "Community" },
    { href: accountHref, label: "Account" },
  ], [accountHref]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = drawerRef.current;
    panel?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerOpen(false);
      if (e.key !== "Tab" || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>("a,button,input,[tabindex]:not([tabindex='-1'])")).filter((el) => !el.hasAttribute("disabled"));
      if (!focusable.length) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, [drawerOpen]);

  function submitUserSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = userQuery.trim();
    if (!q) return;
    setUserSearchOpen(false);
    router.push(`/community?user=${encodeURIComponent(q.replace(/^@/, ""))}`);
  }

  const rightAction = (() => {
    if (current === "Home") {
      if (viewer.kind === "guest") return <Link href="/login" className="inline-flex h-11 items-center rounded-lg bg-lime-400 px-4 text-sm font-semibold text-on-accent">Login</Link>;
      return (
        <Link href="/notifications" aria-label="Notifications" className="relative grid h-11 w-11 place-items-center rounded-full border border-line hover:border-lime-400/60">
          <Bell size={19} aria-hidden />
          {viewer.kind === "user" && viewer.unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-lime-400" />}
        </Link>
      );
    }
    if (current === "Library" && viewer.kind === "user") {
      return <Link href="/library?new=playlist" aria-label="Create playlist" className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-lime-400/60"><Plus size={20} aria-hidden /></Link>;
    }
    if (current === "Community") {
      return <button type="button" onClick={() => setUserSearchOpen(true)} aria-label="Find user profiles" className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-lime-400/60"><Search size={19} aria-hidden /></button>;
    }
    if (current === "Account" && viewer.kind === "user") {
      return <Link href="/settings/account" aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-lime-400/60"><Settings size={19} aria-hidden /></Link>;
    }
    return <span className="h-11 w-11" aria-hidden />;
  })();

  return (
    <>
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-ink-900 hover:border-lime-400/60"
        >
          <span aria-hidden className="grid gap-1.5">
            <span className="block h-0.5 w-5 rounded-full bg-lime-400" />
            <span className="block h-0.5 w-5 rounded-full bg-muted" />
            <span className="block h-0.5 w-5 rounded-full bg-muted" />
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <Link href="/" className="block text-base font-extrabold tracking-[0.18em] text-fg">{brandName}</Link>
          <p className="truncate text-xs text-muted">{current}</p>
        </div>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {nav.map((item) => {
            const active = activeFor(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-3.5 py-2 text-sm transition ${active ? "bg-lime-400/15 text-lime-300" : "text-muted hover:text-fg"}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0">{rightAction}</div>
      </div>

      <nav aria-label="Mobile primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink-950/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {mobileNav.filter((item) => bottomItems.includes(item.label)).map((item) => {
            const Icon = ICONS[item.label] ?? Home;
            const active = activeFor(pathname, item.href);
            return (
              <Link key={item.label} href={item.href} aria-current={active ? "page" : undefined} className="relative grid min-h-14 place-items-center rounded-xl px-1 text-[11px] text-muted hover:text-fg">
                <span className={`absolute top-0 h-1 w-7 rounded-b-full ${active ? "bg-lime-400" : "bg-transparent"}`} />
                {item.label === "Account" && viewer.kind === "user"
                  ? <Avatar url={viewer.avatarUrl} name={viewer.displayName || viewer.username} size={23} />
                  : <Icon size={21} aria-hidden className={active ? "text-lime-400" : ""} />}
                <span className={active ? "text-lime-300" : ""}>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/58" onMouseDown={(e) => { if (e.target === e.currentTarget) setDrawerOpen(false); }}>
          <div
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="flex h-full w-[min(88vw,360px)] flex-col border-r border-line bg-ink-900 p-4 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-lime-400/60">
                <ArrowLeft size={20} aria-hidden />
              </button>
              <Link href="/" onClick={() => setDrawerOpen(false)} className="font-extrabold tracking-[0.18em]">{brandName}</Link>
            </div>

            <nav aria-label="Menu" className="mt-6 grid gap-1">
              {drawer.map((item) => {
                const Icon = ICONS[item.label] ?? Home;
                const active = activeFor(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm ${active ? "bg-lime-400/15 text-lime-300" : "text-muted hover:bg-ink-850 hover:text-fg"}`}
                  >
                    <Icon size={18} aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="mt-auto border-t border-line pt-4">
              {viewer.kind === "user" ? (
                <div className="flex items-center gap-3">
                  <Avatar url={viewer.avatarUrl} name={viewer.displayName || viewer.username} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{viewer.displayName}</p>
                    <p className="truncate text-xs text-muted">@{viewer.username}</p>
                  </div>
                  <Link href="/settings/account" onClick={() => setDrawerOpen(false)} aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-full border border-line hover:border-lime-400/60">
                    <Settings size={18} aria-hidden />
                  </Link>
                </div>
              ) : (
                <Link href="/login" onClick={() => setDrawerOpen(false)} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-lime-400 font-semibold text-on-accent">
                  <LogIn size={18} aria-hidden />
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {userSearchOpen && (
        <div className="fixed inset-0 z-50 grid place-items-start bg-black/60 px-4 pt-20" role="dialog" aria-modal="true" aria-label="Find user profiles">
          <div className="mx-auto w-full max-w-md rounded-2xl border border-line bg-ink-850 p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Find Users Profiles</h2>
              <button type="button" onClick={() => setUserSearchOpen(false)} aria-label="Close search" className="grid h-10 w-10 place-items-center rounded-full border border-line">
                <X size={18} aria-hidden />
              </button>
            </div>
            <form onSubmit={submitUserSearch} className="mt-4 grid gap-3">
              <label className="grid gap-1 text-sm">
                <span className="text-muted">Search Users…</span>
                <input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  autoFocus
                  inputMode="search"
                  placeholder="@username"
                  className="h-11 rounded-lg border border-line bg-ink-900 px-3 text-sm placeholder:text-muted focus:border-lime-400"
                />
              </label>
              <button type="submit" className="h-11 rounded-lg bg-lime-400 font-semibold text-on-accent">Search</button>
              <p className="text-xs text-muted">Stage 4 mein live prefix + trigram profile results add honge. Abhi yeh community page par query bhejta hai.</p>
            </form>
          </div>
        </div>
      )}
    </>
  );
}