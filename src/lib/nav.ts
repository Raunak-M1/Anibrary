/**
 * Navigation only lists routes that are implemented. Flip `built` to true as each page ships
 * so the header never links to a 404.
 */
export const NAV = [
  { href: "/", label: "Home", built: true },
  { href: "/search", label: "Search", built: true },
  { href: "/schedule", label: "Schedule", built: true },
  { href: "/community", label: "Community", built: true },
  { href: "/library", label: "Library", built: true },
  { href: "/news", label: "News", built: true },
  { href: "/rooms", label: "Together", built: true },
] as const;

export const visibleNav = NAV.filter((n) => n.built);

const NAV_FEATURE: Record<string, string> = { "/community": "community", "/news": "news", "/rooms": "rooms" };
/** Header links after the Owner's hide list and feature switches. Pure, so it is unit-tested. */
export function navFor(hidden: readonly string[], features: Record<string, boolean>) {
  return visibleNav.filter((n) => (n.href === "/" || n.href === "/search" || !hidden.includes(n.href)) && (NAV_FEATURE[n.href] === undefined || features[NAV_FEATURE[n.href]!] !== false));
}
