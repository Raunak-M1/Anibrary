/** Pure: the allow-list of editable site settings and their validation. Safe to import from tests and client code. */
import { z } from "zod";

const isHttps = (s: string) => { try { return new URL(s).protocol === "https:"; } catch { return false; } };
const optUrl = z.union([z.literal(""), z.string().trim().max(2048).refine(isHttps, "Must be a valid https:// URL")]);
/** Links the Owner may hide from the header. Home and Search always stay. */
export const HIDEABLE_NAV = ["/schedule", "/community", "/library", "/news"] as const;
export const FEATURES = ["community", "requests", "news", "guides", "leaderboard"] as const;
export type FeatureKey = (typeof FEATURES)[number];

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #b6ff3b");
export const SETTINGS = {
  branding: z.object({ name: z.string().trim().min(1).max(40), tagline: z.string().trim().max(120), accent: hex }).strict(),
  announcement: z.object({ enabled: z.boolean(), text: z.string().trim().max(300) }).strict(),
  maintenance: z.object({ enabled: z.boolean(), message: z.string().trim().max(300) }).strict(),
  seo: z.object({ titleSuffix: z.string().trim().max(40), description: z.string().trim().max(200), noindex: z.boolean(), ogImageUrl: optUrl.default("") }).strict(),
  incident: z.object({ active: z.boolean(), message: z.string().trim().max(300) }).strict(),
  player: z.object({ defaultQuality: z.number().int().nullable(), speeds: z.array(z.number().min(0.25).max(3)).min(1).max(10), autoNext: z.boolean(), showSpeed: z.boolean().default(true), showQuality: z.boolean().default(true), showPip: z.boolean().default(true) }).strict(),
  appearance: z.object({
    logoUrl: optUrl.default(""), footerText: z.string().trim().max(200).default(""),
    hiddenNav: z.array(z.enum(HIDEABLE_NAV)).max(HIDEABLE_NAV.length).default([]), cardStyle: z.enum(["comfortable", "compact"]).default("comfortable"),
  }).strict(),
  /** Social sign-in. Both default to off; provider keys live only in the Supabase dashboard. */
  social: z.object({ google: z.boolean().default(false), apple: z.boolean().default(false) }).strict(),
  /** Social sign-in. Both default to off; provider keys live only in the Supabase dashboard. */
  social: z.object({ google: z.boolean().default(false), apple: z.boolean().default(false) }).strict(),
  features: z.object(Object.fromEntries(FEATURES.map((f) => [f, z.boolean().default(true)])) as Record<FeatureKey, z.ZodDefault<z.ZodBoolean>>).strict(),
} as const;
export type SettingKey = keyof typeof SETTINGS;
export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

export function validateSetting(key: string, value: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  if (!(key in SETTINGS)) return { ok: false, error: "Unknown setting" };
  const p = SETTINGS[key as SettingKey].safeParse(value);
  return p.success ? { ok: true, value: p.data } : { ok: false, error: `${p.error.issues[0]?.path.join(".") || "value"}: ${p.error.issues[0]?.message}` };
}
