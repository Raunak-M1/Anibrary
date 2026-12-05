import "server-only";
import { supabaseConfigured } from "./config";
import { createUserClient, getVerifiedUser } from "./supabase/server";

export interface UiPrefs {
  density: "comfortable" | "compact";
}

export const DEFAULT_UI: UiPrefs = { density: "comfortable" };

/**
 * ANIBRARY is dark-only. Old saved theme values are ignored, not rejected.
 * Density is still respected.
 */
export async function getUiPrefs(): Promise<UiPrefs> {
  if (!supabaseConfigured()) return DEFAULT_UI;
  try {
    const user = await getVerifiedUser();
    if (!user) return DEFAULT_UI;
    const { data } = await (await createUserClient())
      .from("user_preferences")
      .select("density")
      .eq("user_id", user.id)
      .maybeSingle();

    return { density: data?.density === "compact" ? "compact" : "comfortable" };
  } catch {
    return DEFAULT_UI;
  }
}