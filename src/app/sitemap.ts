import type { MetadataRoute } from "next";
import { supabaseConfigured } from "@/lib/config";
import { createAnonClient } from "@/lib/supabase/anon";

export const dynamic = "force-dynamic";

/** Only real, public URLs from the database. If the database is unreachable the sitemap lists static pages only — nothing is invented. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const pages = ["", "/search", "/schedule", "/community", "/news", "/guides", "/requests", "/leaderboard", "/status"].map((p) => ({ url: `${base}${p}` }));
  if (!supabaseConfigured()) return pages;
  try {
    const db = createAnonClient();
    const [a, n] = await Promise.all([
      db.from("anime").select("slug,updated_at").order("updated_at", { ascending: false }).limit(5000),
      db.from("news_articles").select("slug,published_at").order("published_at", { ascending: false }).limit(1000),
    ]);
    return [
      ...pages,
      ...(a.data ?? []).map((r) => ({ url: `${base}/anime/${r.slug}`, lastModified: new Date(r.updated_at as string) })),
      ...(n.data ?? []).map((r) => ({ url: `${base}/news/${r.slug}`, lastModified: new Date(r.published_at as string) })),
    ];
  } catch {
    return pages;
  }
}
