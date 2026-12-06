import { SettingForm, type SettingField } from "@/components/admin/AdminActions";
import { FEATURES, HIDEABLE_NAV, SETTING_KEYS, SETTINGS, type SettingKey } from "@/lib/admin/settings";
import { createAdminClient } from "@/lib/supabase/admin";

const DEFAULTS: Record<SettingKey, Record<string, unknown>> = {
  branding: { name: "ANIBRARY", tagline: "Your Anime. Your Library.", accent: "#b6ff3b" },
  announcement: { enabled: false, text: "" }, maintenance: { enabled: false, message: "" },
  seo: { titleSuffix: "ANIBRARY", description: "Your Anime. Your Library.", noindex: false, ogImageUrl: "" }, incident: { active: false, message: "" },
  player: { defaultQuality: null, speeds: [0.5, 0.75, 1, 1.25, 1.5, 2], autoNext: true, showSpeed: true, showQuality: true, showPip: true },
  appearance: { logoUrl: "", footerText: "", hiddenNav: [], cardStyle: "comfortable" },
  features: Object.fromEntries(FEATURES.map((f) => [f, true])),
  social: { google: false, apple: false },
};
const NAV_LABEL: Record<string, string> = { "/schedule": "Schedule", "/community": "Community", "/library": "Library", "/news": "News" };
const FEATURE_LABEL: Record<string, string> = { community: "Community (posts, comments)", requests: "Anime requests", news: "News", guides: "Guides & FAQ", leaderboard: "Leaderboard" };

const FORMS: { key: SettingKey; title: string; fields: SettingField[] }[] = [
  { key: "branding", title: "Branding", fields: [{ name: "name", label: "Site name", type: "text" }, { name: "tagline", label: "Tagline", type: "text" }, { name: "accent", label: "Accent colour (hex)", type: "color" }] },
  { key: "appearance", title: "Logo, footer, navigation and cards", fields: [
    { name: "logoUrl", label: "Logo image URL (https; leave empty to use the built-in logo)", type: "url", upload: "logo" },
    { name: "footerText", label: "Footer text (empty = default)", type: "text" },
    { name: "hiddenNav", label: "Hide these header links", type: "multi", options: HIDEABLE_NAV.map((h) => ({ value: h, label: NAV_LABEL[h] ?? h })), hint: "Home and Search always stay. Hiding a link does not switch the page off; use Features for that." },
    { name: "cardStyle", label: "Anime card style", type: "select", options: [{ value: "comfortable", label: "Comfortable (poster + details)" }, { value: "compact", label: "Compact (smaller poster, no details line)" }] },
  ] },
  { key: "features", title: "Features on or off", fields: FEATURES.map((f): SettingField => ({ name: f, label: FEATURE_LABEL[f] ?? f, type: "bool" })) },
  { key: "social", title: "Social sign-in", fields: [
    { name: "google", label: "Continue with Google", type: "bool", hint: "Needs a free Google Cloud OAuth client. Paste the client ID and secret in Supabase: Authentication, then Providers, then Google. Callback URL: <your-supabase-url>/auth/v1/callback. This app never stores the keys." },
    { name: "apple", label: "Continue with Apple", type: "bool", hint: "Needs a paid Apple Developer account, a Services ID and a signing key. Paste them in Supabase: Authentication, then Providers, then Apple. Same callback URL. This app never stores the keys." },
  ] },
  { key: "announcement", title: "Announcement banner", fields: [{ name: "enabled", label: "Show banner", type: "bool" }, { name: "text", label: "Text", type: "text" }] },
  { key: "maintenance", title: "Maintenance mode (public pages only; admin and login stay available)", fields: [{ name: "enabled", label: "Enable maintenance mode", type: "bool" }, { name: "message", label: "Message", type: "text" }] },
  { key: "incident", title: "Status-page incident", fields: [{ name: "active", label: "Show incident on /status", type: "bool" }, { name: "message", label: "Message", type: "text" }] },
  { key: "seo", title: "SEO and sharing", fields: [{ name: "titleSuffix", label: "Title suffix", type: "text" }, { name: "description", label: "Default description", type: "text" }, { name: "ogImageUrl", label: "Social share image URL (https, about 1200×630)", type: "url", upload: "og" }, { name: "noindex", label: "Ask search engines not to index the site", type: "bool" }] },
  { key: "player", title: "Player defaults (also apply to guests)", fields: [
    { name: "autoNext", label: "Auto-play next episode by default", type: "bool" }, { name: "defaultQuality", label: "Default quality (blank = automatic)", type: "number" },
    { name: "showSpeed", label: "Show the speed menu", type: "bool" }, { name: "showQuality", label: "Show the quality menu", type: "bool" }, { name: "showPip", label: "Show the picture-in-picture button", type: "bool" },
  ] },
];

/** Renders the settings forms for the given keys. Values are public by design; secrets never live here. */
export async function SettingsSection({ keys }: { keys: SettingKey[] }) {
  const { data } = await createAdminClient().from("site_settings").select("key,value").in("key", SETTING_KEYS);
  const stored = new Map((data ?? []).map((r) => [r.key as string, r.value as Record<string, unknown>]));
  return (
    <>
      {FORMS.filter((f) => keys.includes(f.key)).map((f) => {
        const merged = { ...DEFAULTS[f.key], ...(stored.get(f.key) ?? {}) };
        // Drop keys the strict schema doesn't know so old rows can't block saving.
        const known = Object.keys((SETTINGS[f.key] as unknown as { shape: Record<string, unknown> }).shape);
        const initial = Object.fromEntries(Object.entries(merged).filter(([k]) => known.includes(k)));
        return <SettingForm key={f.key} settingKey={f.key} title={f.title} fields={f.fields} initial={initial} />;
      })}
    </>
  );
}
