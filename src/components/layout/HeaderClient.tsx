"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import {
  Bell,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { SideDrawer } from "./SideDrawer";
import { BottomBar } from "./BottomBar";

export type Viewer =
  | { kind: "guest" }
  | { kind: "owner" }
  | {
      kind: "user";
      username: string;
      displayName: string;
      avatarUrl: string | null;
      unread: number;
    };

interface NavItem {
  href: string;
  label: string;
}

interface Props {
  brandName: string;
  nav: NavItem[];
  viewer: Viewer;
}

function currentSection(pathname: string) {
  if (pathname === "/") return "Home";
  if (pathname.startsWith("/library")) return "Library";
  if (pathname.startsWith("/search")) return "Search";
  if (pathname.startsWith("/community")) return "Community";

  if (
    pathname.startsWith("/profile") ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/admin")
  ) {
    return "Account";
  }

  if (pathname.startsWith("/news")) return "News";
  if (pathname.startsWith("/schedule")) return "Schedule";
  if (pathname.startsWith("/privacy")) return "Privacy";
  if (pathname.startsWith("/terms")) return "Terms";
  if (pathname.startsWith("/feedback")) return "Feedback";
  if (pathname.startsWith("/support")) return "Support";

  return "ANIBRARY";
}

function MenuGlyph() {
  return (
    <span aria-hidden className="grid w-5 gap-1">
      <span className="block h-0.5 w-5 rounded-full bg-lime-400" />
      <span className="block h-0.5 w-5 rounded-full bg-muted" />
      <span className="block h-0.5 w-5 rounded-full bg-muted" />
    </span>
  );
}

export function HeaderClient({ brandName, nav, viewer }: Props) {
  const pathname = usePathname();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeDrawer = useCallback((restoreFocus = false) => {
    setDrawerOpen(false);
    if (restoreFocus) {
      window.setTimeout(() => menuButtonRef.current?.focus(), 0);
    }
  }, []);

  const section = currentSection(pathname);

  const desktopLink = (href: string) => {
    const active =
      href === "/"
        ? pathname === "/"
        : pathname === href || pathname.startsWith(`${href}/`);

    return `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      active
        ? "text-lime-400"
        : "text-muted hover:bg-ink-850 hover:text-fg"
    }`;
  };

  function rightAction() {
    if (section === "Home") {
      if (viewer.kind === "guest") {
        return (
          <Link
            href="/login"
            style={{ color: "#0a0f02" }}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-lime-400 px-4 text-sm font-bold text-[#0a0f02] hover:bg-lime-300"
          >
            Login
          </Link>
        );
      }

      if (viewer.kind === "user") {
        return (
          <Link
            href="/notifications"
            aria-label={
              viewer.unread > 0
                ? `Notifications, ${viewer.unread} unread`
                : "Notifications"
            }
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
          >
            <Bell size={20} aria-hidden />
            {viewer.unread > 0 && (
              <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-lime-400 px-1 text-[10px] font-bold leading-5 text-on-accent">
                {viewer.unread > 99 ? "99+" : viewer.unread}
              </span>
            )}
          </Link>
        );
      }

      return (
        <Link
          href="/admin"
          aria-label="Open admin panel"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        >
          <Settings size={20} aria-hidden />
        </Link>
      );
    }

    if (section === "Library" && viewer.kind === "user") {
      return (
        <Link
          href="/library?create=1"
          aria-label="Create playlist"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        >
          <Plus size={21} aria-hidden />
        </Link>
      );
    }

    if (section === "Community") {
      return (
        <Link
          href="/community?find=users"
          aria-label="Find user profiles"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        >
          <Search size={20} aria-hidden />
        </Link>
      );
    }

    if (section === "Account" && viewer.kind !== "guest") {
      return (
        <Link
          href={viewer.kind === "owner" ? "/admin/settings" : "/settings/account"}
          aria-label="Open settings"
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-muted hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        >
          <Settings size={20} aria-hidden />
        </Link>
      );
    }

    return <span aria-hidden className="h-11 w-11" />;
  }

  return (
    <>
      <div className="mx-auto flex min-h-16 max-w-[1500px] items-center gap-3 px-3 sm:px-6">
        <button
          ref={menuButtonRef}
          type="button"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          aria-expanded={drawerOpen}
          aria-controls="site-drawer"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line hover:bg-ink-850 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 md:hidden"
        >
          <MenuGlyph />
        </button>

        <Link
          href="/"
          className="min-w-0 shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        >
          <span className="block truncate text-xl font-black tracking-[0.12em] text-lime-400 sm:text-2xl">
            {brandName}
          </span>
          <span className="block truncate text-[11px] leading-4 text-muted">
            {section}
          </span>
        </Link>

        <nav
          aria-label="Desktop primary navigation"
          className="ml-5 hidden items-center gap-1 md:flex"
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(`${item.href}/`))
                  ? "page"
                  : undefined
              }
              className={desktopLink(item.href)}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center">
          {rightAction()}
        </div>
      </div>

      <SideDrawer
        brandName={brandName}
        nav={nav}
        open={drawerOpen}
        viewer={viewer}
        onClose={closeDrawer}
      />

      <BottomBar nav={nav} viewer={viewer} />
    </>
  );
}
