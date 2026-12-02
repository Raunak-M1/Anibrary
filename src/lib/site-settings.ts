import "server-only";
import { SETTINGS, type FeatureKey } from "./admin/settings";
import { z } from "zod";
import { TAGS, cachedPublic } from "./cache";
import { supabaseConfigured } from "./config";
import { createAnonClient } from "./supabase/anon";

export interface PublicSettings {
  branding: { name: string; tagline: string; accent: string };
  announcement: { enabled: boolean; text: string };
  maintenance: { enabled: boolean; message: string };
  seo: { titleSuffix: string; description: string; noindex: boolean; ogImageUrl: string };
  appearance: z.infer<typeof SETTINGS.appearance>;
  features: Record<FeatureKey, boolean>;
}
export const DEFAULT_ACCENT = "#b6ff3b";
const DEFAULTS: PublicSettings = {
  branding: { name: "ANIBRARY", tagline: "Your Anime. Your Library.", accent: DEFAULT_ACCENT },
  announcement: { enabled: false, text: "" }, maintenance: { enabled: false, message: "" },
  seo: { titleSuffix: "ANIBRARY", description: "Discover, track and watch anime. Browse freely — no account needed.", noindex: false, ogImageUrl: "" },
  appearance: SETTINGS.appearance.parse({}), features: SETTINGS.features.parse({}),
};

/** One database read per minute for the whole site (instead of one per page view); the Owner's Save clears it at once. Throws on a failed read so errors are not cached. */
const loadSettings = cachedPublic("public-settings", TAGS.settings, 60, async (): Promise<PublicSettings> => {
  const { data, error } = await createAnonClient().from("site_settings").select("key,value").in("key", ["branding", "announcement", "maintenance", "seo", "appearance", "features"]);
  if (error) throw new Error("settings read failed");
  const out: PublicSettings = structuredClone(DEFAULTS);
  for (const row of data ?? []) {
    const k = row.key as keyof PublicSettings;
    if (!(k in SETTINGS)) continue;
    const parsed = SETTINGS[k].safeParse(row.value);
    if (parsed.success) (out as unknown as Record<string, unknown>)[k] = parsed.data;
  }
  return out;
});

/** Never throws: a missing/invalid row or an unreachable database falls back to defaults so the site still renders. */
export async function getPublicSettings(): Promise<PublicSettings> {
  if (!supabaseConfigured()) return DEFAULTS;
  try { return await loadSettings(); } catch { return DEFAULTS; }
}
