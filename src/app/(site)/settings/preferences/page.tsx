import { PreferencesForm, type Prefs } from "@/components/account/PreferencesForm";
import { requireProfile } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

const FALLBACK_TZ = ["UTC", "America/New_York", "America/Chicago", "America/Los_Angeles", "America/Sao_Paulo", "Europe/London", "Europe/Paris", "Europe/Berlin", "Africa/Lagos", "Asia/Dubai", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok", "Asia/Shanghai", "Asia/Tokyo", "Australia/Sydney"];

export default async function PreferencesSettings() {
  const { user } = await requireProfile("/settings/preferences");
  const sb = await createUserClient();
  const [{ data: row }, { data: langs }] = await Promise.all([
    sb.from("user_preferences").select("remember_server,remember_language,default_audio_language_id,default_subtitle_language_id,default_quality,auto_next,skip_intro,skip_outro,playback_speed,timezone,notify_community").eq("user_id", user.id).maybeSingle(),
    sb.from("languages").select("id,label").eq("enabled", true).order("sort_order"),
  ]);
  const initial: Prefs = {
    rememberServer: row?.remember_server ?? true, rememberLanguage: row?.remember_language ?? true,
    defaultAudioLanguageId: (row?.default_audio_language_id as number | null) ?? null, defaultSubtitleLanguageId: (row?.default_subtitle_language_id as number | null) ?? null, defaultQuality: (row?.default_quality as number | null) ?? null,
    autoNext: row?.auto_next ?? true, skipIntro: row?.skip_intro ?? false, skipOutro: row?.skip_outro ?? false,
    playbackSpeed: Number(row?.playback_speed ?? 1), timezone: (row?.timezone as string | undefined) ?? "UTC", notifyCommunity: row?.notify_community ?? true,
  };
  let zones = FALLBACK_TZ;
  try { const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone"); if (all?.length) zones = ["UTC", ...all.filter((z) => z !== "UTC")]; } catch { /* use fallback list */ }
  return <PreferencesForm initial={initial} languages={(langs ?? []).map((l) => ({ id: l.id as number, name: l.label as string }))} timezones={zones} />;
}
