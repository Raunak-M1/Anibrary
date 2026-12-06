/** Pure social helpers: the platform allow-list, link checks and number formatting. No I/O, so every rule is unit-tested. */

export const PLATFORMS = [
  "instagram", "youtube", "discord", "telegram", "x",
  "reddit", "facebook", "twitch", "anilist", "myanimelist",
] as const;
export type Platform = (typeof PLATFORMS)[number];

/** A generic "Website" and WhatsApp are deliberately absent (privacy and safety). */
export const PLATFORM_LABEL: Record<Platform, string> = {
  instagram: "Instagram", youtube: "YouTube", discord: "Discord", telegram: "Telegram",
  x: "X", reddit: "Reddit", facebook: "Facebook", twitch: "Twitch",
  anilist: "AniList", myanimelist: "MyAnimeList",
};

export const PLATFORM_HOSTS: Record<Platform, readonly string[]> = {
  instagram: ["instagram.com", "instagr.am"],
  youtube: ["youtube.com", "youtu.be", "m.youtube.com"],
  discord: ["discord.gg", "discord.com"],
  telegram: ["t.me", "telegram.me"],
  x: ["x.com", "twitter.com"],
  reddit: ["reddit.com", "old.reddit.com"],
  facebook: ["facebook.com", "fb.com", "m.facebook.com"],
  twitch: ["twitch.tv", "m.twitch.tv"],
  anilist: ["anilist.co"],
  myanimelist: ["myanimelist.net"],
};

export function isPlatform(v: string): v is Platform {
  return (PLATFORMS as readonly string[]).includes(v);
}

/** https only, no credentials in the URL, and the host must belong to that platform. */
export function isValidPlatformUrl(platform: string, url: string): boolean {
  if (!isPlatform(platform)) return false;
  let u: URL;
  try { u = new URL(url.trim()); } catch { return false; }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  if (url.trim().length > 300) return false;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  return PLATFORM_HOSTS[platform].includes(host);
}

/** 999 stays 999; 1200 becomes 1.2K; 1_000_000 becomes 1M. */
export function shortCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "0";
  if (n < 1000) return String(Math.floor(n));
  if (n < 1_000_000) {
    const v = n / 1000;
    return `${v < 10 ? v.toFixed(1).replace(/\.0$/, "") : Math.floor(v)}K`;
  }
  const v = n / 1_000_000;
  return `${v < 10 ? v.toFixed(1).replace(/\.0$/, "") : Math.floor(v)}M`;
}

/** APR is hidden when nobody has rated, and the count is always shown beside it. */
export function formatApr(apr: number | null | undefined, ratingCount: number): string | null {
  if (apr == null || ratingCount <= 0) return null;
  return apr.toFixed(1);
}
