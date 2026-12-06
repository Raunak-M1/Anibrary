import { DisplayForm } from "@/components/account/DisplayForm";
import { requireProfile } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export default async function DisplaySettings() {
  const { user } = await requireProfile("/settings/display");
  const { data } = await (await createUserClient())
    .from("user_preferences")
    .select("density")
    .eq("user_id", user.id)
    .maybeSingle();

  return <DisplayForm density={(data?.density as "comfortable" | "compact" | undefined) ?? "comfortable"} />;
}