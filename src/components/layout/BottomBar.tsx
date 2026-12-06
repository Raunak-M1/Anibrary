"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Library, Search, User, Users } from "lucide-react";
import { Avatar } from "@/components/account/Avatar";
import type { Viewer } from "./HeaderClient";

interface NavItem {
  href: string;
  label: string;
}

interface Props {
  nav: NavItem[];
  viewer: Viewer;
}

function navEnabled(nav: NavItem[], href: string) {
  return nav.some((item) => item.href === href);
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomBar({ nav, viewer }: Props) {
  const pathname = usePathname();

  const accountHref =
    viewer.kind === "user"
      ? `/profile/${viewer.username}`
      : viewer.kind === "owner"
        ? "/admin"
        : "/login";

  const accountActive =
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/settings") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/admin");

  const items = [
    {
      href: "/",
      label: "Home",
      enabled: true,
      active: isActive(pathname, "/"),
      icon: <Home size={21} aria-hidden />,
    },
    {
      href: "/library",
      label: "Library",
      enabled: navEnabled(nav, "/library"),
      active: isActive(pathname, "/library"),
      icon: <Library size={21} aria-hidden />,
    },
    {
      href: "/search",
      label: "Search",
      enabled: true,
      active: isActive(pathname, "/search"),
      icon: <Search size={21} aria-hidden />,
    },
    {
      href: "/community",
      label: "Community",
      enabled: navEnabled(nav, "/community"),
      active: isActive(pathname, "/community"),
      icon: <Users size={21} aria-hidden />,
    },
    {
      href: accountHref,
      label: "Account",
      enabled: true,
      active: accountActive,
      icon:
        viewer.kind === "user" ? (
          <Avatar
            url={viewer.avatarUrl}
            name={viewer.displayName}
            size={24}
          />
        ) : (
          <User size={21} aria-hidden />
        ),
    },
  ].filter((item) => item.enabled);

  return (
    <nav
      aria-label="Mobile primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink-950 md:hidden"
    >
      <ul className="mx-auto grid h-[calc(4.25rem+env(safe-area-inset-bottom))] max-w-xl grid-flow-col auto-cols-fr pb-[env(safe-area-inset-bottom)]">
        {items.map((item) => (
          <li key={item.label} className="min-w-0">
            <Link
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`relative flex h-full min-h-11 flex-col items-center justify-center gap-1 px-1 text-[10px] font-medium transition-colors ${
                item.active
                  ? "text-lime-400"
                  : "text-muted hover:text-fg"
              }`}
            >
              <span
                aria-hidden
                className={`absolute inset-x-3 top-0 h-0.5 rounded-b-full bg-lime-400 transition-opacity ${
                  item.active ? "opacity-100" : "opacity-0"
                }`}
              />
              <span className="grid h-6 place-items-center">{item.icon}</span>
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
