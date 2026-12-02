"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/settings/account", label: "Account" },
  { href: "/settings/preferences", label: "Preferences" },
  { href: "/settings/display", label: "Display" },
  { href: "/settings/notifications", label: "Notifications" },
  { href: "/settings/privacy", label: "Privacy" },
  { href: "/settings/integrations", label: "Integrations" },
  { href: "/settings/security", label: "Security" },
];

export function SettingsTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Settings" className="flex flex-wrap gap-2">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined}
          className={`rounded-full border px-3.5 py-1.5 text-sm ${path === t.href ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-line text-muted hover:text-fg"}`}>{t.label}</Link>
      ))}
    </nav>
  );
}
