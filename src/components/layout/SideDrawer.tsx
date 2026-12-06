"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  FileText,
  HelpCircle,
  Home,
  Library,
  LogIn,
  LogOut,
  Mail,
  MessageSquareText,
  Newspaper,
  Search,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/account/Avatar";
import type { Viewer } from "./HeaderClient";

interface NavItem {
  href: string;
  label: string;
}

interface Props {
  brandName: string;
  nav: NavItem[];
  open: boolean;
  viewer: Viewer;
  onClose: (restoreFocus?: boolean) => void;
}

function navEnabled(nav: NavItem[], href: string) {
  return nav.some((item) => item.href === href);
}

export function SideDrawer({
  brandName,
  nav,
  open,
  viewer,
  onClose,
}: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const panelRef = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const panel = panelRef.current;
    const focusable = panel?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );

    focusable?.[0]?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose(true);
        return;
      }

      if (event.key !== "Tab" || !focusable?.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) onClose(false);
    // Closing only when the route itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setBusy(false);
      onClose(false);
      router.push("/");
      router.refresh();
    }
  }

  if (!open) return null;

  const itemClass =
    "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted transition-colors hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400";

  return (
    <div className="fixed inset-0 z-50 md:hidden">
      <button
        type="button"
        aria-label="Close navigation"
        className="absolute inset-0 bg-black/70"
        onClick={() => onClose(true)}
      />

      <aside
        ref={panelRef}
        id="site-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        className="absolute inset-y-0 left-0 flex w-[min(88vw,22rem)] flex-col border-r border-line bg-ink-950 shadow-2xl"
      >
        <div className="flex min-h-16 items-center gap-3 border-b border-line px-4">
          <button
            type="button"
            onClick={() => onClose(true)}
            aria-label="Close navigation"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-ink-850 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
          >
            <ArrowLeft size={22} aria-hidden />
          </button>

          <Link
            href="/"
            onClick={() => onClose(false)}
            className="truncate text-xl font-black tracking-[0.12em] text-lime-400"
          >
            {brandName}
          </Link>
        </div>

        <nav
          aria-label="Drawer navigation"
          className="flex-1 overflow-y-auto overscroll-contain px-3 py-4"
        >
          <ul className="grid gap-1">
            <li>
              <Link href="/" onClick={() => onClose(false)} className={itemClass}>
                <Home size={19} aria-hidden />
                Home
              </Link>
            </li>

            {navEnabled(nav, "/library") && (
              <li>
                <Link
                  href="/library"
                  onClick={() => onClose(false)}
                  className={itemClass}
                >
                  <Library size={19} aria-hidden />
                  Library
                </Link>
              </li>
            )}

            <li>
              <Link
                href="/search"
                onClick={() => onClose(false)}
                className={itemClass}
              >
                <Search size={19} aria-hidden />
                Search
              </Link>
            </li>

            {navEnabled(nav, "/community") && (
              <li>
                <Link
                  href="/community"
                  onClick={() => onClose(false)}
                  className={itemClass}
                >
                  <Users size={19} aria-hidden />
                  Community
                </Link>
              </li>
            )}

            {navEnabled(nav, "/news") && (
              <li>
                <Link
                  href="/news"
                  onClick={() => onClose(false)}
                  className={itemClass}
                >
                  <Newspaper size={19} aria-hidden />
                  News
                </Link>
              </li>
            )}
          </ul>

          <div className="my-4 border-t border-line" />

          <ul className="grid gap-1">
            <li>
              <Link
                href="/feedback"
                onClick={() => onClose(false)}
                className={itemClass}
              >
                <MessageSquareText size={19} aria-hidden />
                Share Feedback
              </Link>
            </li>

            <li>
              <Link
                href="/guides"
                onClick={() => onClose(false)}
                className={itemClass}
              >
                <HelpCircle size={19} aria-hidden />
                Get help
              </Link>
            </li>

            <li>
              <Link
                href="/support"
                onClick={() => onClose(false)}
                className={itemClass}
              >
                <Mail size={19} aria-hidden />
                Contact us
              </Link>
            </li>

            <li>
              <Link
                href="/privacy"
                onClick={() => onClose(false)}
                className={itemClass}
              >
                <ShieldCheck size={19} aria-hidden />
                Privacy policy
              </Link>
            </li>

            <li>
              <Link
                href="/terms"
                onClick={() => onClose(false)}
                className={itemClass}
              >
                <FileText size={19} aria-hidden />
                Terms &amp; Conditions
              </Link>
            </li>
          </ul>
        </nav>

        <div className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {viewer.kind === "guest" ? (
            <Link
              href="/login"
              onClick={() => onClose(false)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-4 py-2.5 text-sm font-bold text-[#0a0f02] hover:bg-lime-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
            >
              <LogIn size={18} aria-hidden />
              Login
            </Link>
          ) : viewer.kind === "owner" ? (
            <div className="grid gap-2">
              <div className="flex items-center gap-3 rounded-xl bg-ink-850 p-2">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-lime-400/10 text-lime-400">
                  <ShieldCheck size={20} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-fg">KEY ID</p>
                  <p className="text-xs text-muted">Admin session</p>
                </div>
                <Link
                  href="/admin"
                  onClick={() => onClose(false)}
                  aria-label="Open admin settings"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-ink-800 hover:text-fg"
                >
                  <Settings size={19} aria-hidden />
                </Link>
              </div>

              <button
                type="button"
                onClick={logout}
                disabled={busy}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line px-4 py-2 text-sm text-muted hover:text-fg disabled:opacity-50"
              >
                <LogOut size={18} aria-hidden />
                {busy ? "Signing out…" : "Log out"}
              </button>
            </div>
          ) : (
            <div className="grid gap-2">
              <div className="flex items-center gap-3 rounded-xl bg-ink-850 p-2">
                <Link
                  href={`/profile/${viewer.username}`}
                  onClick={() => onClose(false)}
                  aria-label={`Open ${viewer.displayName}'s profile`}
                  className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
                >
                  <Avatar
                    url={viewer.avatarUrl}
                    name={viewer.displayName}
                    size={40}
                  />
                </Link>

                <Link
                  href={`/profile/${viewer.username}`}
                  onClick={() => onClose(false)}
                  className="min-w-0 flex-1"
                >
                  <span className="block truncate text-sm font-semibold text-fg">
                    {viewer.displayName}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    @{viewer.username}
                  </span>
                </Link>

                <Link
                  href="/settings/account"
                  onClick={() => onClose(false)}
                  aria-label="Open settings"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
                >
                  <Settings size={19} aria-hidden />
                </Link>
              </div>

              <button
                type="button"
                onClick={logout}
                disabled={busy}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line px-4 py-2 text-sm text-muted hover:text-fg disabled:opacity-50"
              >
                <LogOut size={18} aria-hidden />
                {busy ? "Signing out…" : "Log out"}
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
