import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { getPublicSettings } from "@/lib/site-settings";

const LINKS: { href: string; label: string; feature?: "news" | "guides" | "requests" | "leaderboard" }[] = [
  { href: "/news", label: "News", feature: "news" }, { href: "/guides", label: "Guides & FAQ", feature: "guides" }, { href: "/requests", label: "Requests", feature: "requests" },
  { href: "/support", label: "Support" }, { href: "/leaderboard", label: "Leaderboard", feature: "leaderboard" }, { href: "/status", label: "Status" },
];

export async function Footer() {
  const s = await getPublicSettings();
  const links = LINKS.filter((l) => !l.feature || s.features[l.feature]);
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-8 text-sm text-muted sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Logo logoUrl={s.appearance.logoUrl || undefined} name={s.branding.name} />
          <nav aria-label="Footer"><ul className="flex flex-wrap gap-x-5 gap-y-2">{links.map((l) => <li key={l.href}><Link href={l.href} className="hover:text-lime-400">{l.label}</Link></li>)}</ul></nav>
        </div>
        <p>{s.appearance.footerText || `${s.branding.tagline} · ${s.branding.name} does not host video; players load only sources the site owner is authorized to distribute.`}</p>
      </div>
    </footer>
  );
}
