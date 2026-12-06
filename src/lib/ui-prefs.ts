import "server-only";
import { supabaseConfigured } from "./config";
import { createUserClient, getVerifiedUser } from "./supabase/server";

/** The site is dark only. Old saved theme values in user_preferences are ignored, never rejected. */
export interface UiPrefs { density: "comfortable" | "compact" }
export const DEFAULT_UI: UiPrefs = { density: "comfortable" };

/** Density of the signed-in user. Guests and any failure fall back to comfortable. */
export async function getUiPrefs(): Promise<UiPrefs> {
  if (!supabaseConfigured()) return DEFAULT_UI;
  try {
    const user = await getVerifiedUser();
    if (!user) return DEFAULT_UI;
    const { data } = await (await createUserClient()).from("user_preferences").select("density").eq("user_id", user.id).maybeSingle();
    return { density: data?.density === "compact" ? "compact" : "comfortable" };
  } catch {
    return DEFAULT_UI;
  }
}
