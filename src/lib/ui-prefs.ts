import "server-only";
import { supabaseConfigured } from "./config";
import { createUserClient, getVerifiedUser } from "./supabase/server";

export interface UiPrefs { theme: "dark" | "light" | "system"; density: "comfortable" | "compact" }
export const DEFAULT_UI: UiPrefs = { theme: "dark", density: "comfortable" };

/** Theme and density of the signed-in user. Guests and any failure fall back to the dark, comfortable defaults. */
export async function getUiPrefs(): Promise<UiPrefs> {
  if (!supabaseConfigured()) return DEFAULT_UI;
  try {
    const user = await getVerifiedUser();
    if (!user) return DEFAULT_UI;
    const { data } = await (await createUserClient()).from("user_preferences").select("theme,density").eq("user_id", user.id).maybeSingle();
    const theme = data?.theme === "light" || data?.theme === "system" ? data.theme : "dark";
    return { theme, density: data?.density === "compact" ? "compact" : "comfortable" };
  } catch {
    return DEFAULT_UI;
  }
}
