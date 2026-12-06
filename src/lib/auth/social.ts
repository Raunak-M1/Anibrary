import "server-only";
import { supabaseConfigured } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { SETTINGS } from "@/lib/admin/settings";

export interface SocialFlags { google: boolean; apple: boolean }
const OFF: SocialFlags = { google: false, apple: false };

/** Which social providers the Owner switched on. Any failure means "off", so a button never lies. */
export async function getSocialFlags(): Promise<SocialFlags> {
  if (!supabaseConfigured()) return OFF;
  try {
    const { data } = await createAdminClient()
      .from("site_settings").select("value").eq("key", "social").maybeSingle();
    const parsed = SETTINGS.social.safeParse(data?.value ?? {});
    return parsed.success ? parsed.data : OFF;
  } catch {
    return OFF;
  }
}
