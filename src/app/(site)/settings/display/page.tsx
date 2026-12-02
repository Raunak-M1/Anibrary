import { DisplayForm } from "@/components/account/DisplayForm";
import { requireProfile } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export default async function DisplaySettings() {
  const { user } = await requireProfile("/settings/display");
  const { data } = await (await createUserClient()).from("user_preferences").select("theme,density").eq("user_id", user.id).maybeSingle();
  return <DisplayForm theme={(data?.theme as "dark" | "light" | "system" | undefined) ?? "dark"} density={(data?.density as "comfortable" | "compact" | undefined) ?? "comfortable"} />;
}
