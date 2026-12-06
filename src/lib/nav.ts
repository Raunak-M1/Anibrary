export const TOP_NAV = [
  { href: "/", label: "Home", built: true },
  { href: "/library", label: "Library", built: true },
  { href: "/search", label: "Search", built: true },
  { href: "/community", label: "Community", built: true },
  { href: "/news", label: "News", built: true },
] as const;

export const BOTTOM_NAV = [
  { href: "/", label: "Home", built: true },
  { href: "/library", label: "Library", built: true },
  { href: "/search", label: "Search", built: true },
  { href: "/community", label: "Community", built: true },
  { href: "/account", label: "Account", built: true },
] as const;

export const DRAWER_NAV = [
  { href: "/", label: "Home", built: true },
  { href: "/library", label: "Library", built: true },
  { href: "/search", label: "Search", built: true },
  { href: "/community", label: "Community", built: true },
  { href: "/news", label: "News", built: true },
  { href: "/feedback", label: "Share Feedback", built: true },
  { href: "/guides", label: "Get help", built: true, feature: "guides" },
  { href: "/support", label: "Contact us", built: true },
  { href: "/privacy", label: "Privacy policy", built: true },
  { href: "/terms", label: "Terms & Conditions", built: true },
] as const;

export const visibleNav = TOP_NAV.filter((n) => n.built);

const NAV_FEATURE: Record<string, string> = {
  "/community": "community",
  "/news": "news",
  "/guides": "guides",
};

export function navFor(hidden: readonly string[], features: Record<string, boolean>) {
  return visibleNav.filter((n) => (
    (n.href === "/" || n.href === "/search" || !hidden.includes(n.href)) &&
    (NAV_FEATURE[n.href] === undefined || features[NAV_FEATURE[n.href]!] !== false)
  ));
}

export function drawerFor(hidden: readonly string[], features: Record<string, boolean>) {
  return DRAWER_NAV.filter((n) => (
    (n.href === "/" || n.href === "/search" || !hidden.includes(n.href)) &&
    (NAV_FEATURE[n.href] === undefined || features[NAV_FEATURE[n.href]!] !== false)
  ));
}