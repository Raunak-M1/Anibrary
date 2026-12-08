import { NotificationPrefsForm } from "@/components/account/NotificationPrefsForm";
import { requireProfile } from "@/lib/auth/session";
import { emailConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export default async function NotificationSettings() {
  const { user } = await requireProfile("/settings/notifications");
  const { data } = await (await createUserClient())
    .from("user_preferences")
    .select("notify_community,notify_mentions,notify_episodes,notify_announcements,notify_follows,email_notifications")
    .eq("user_id", user.id)
    .maybeSingle();

  return (
    <NotificationPrefsForm
      emailAvailable={emailConfigured()}
      initial={{
        community: data?.notify_community ?? true,
        mentions: data?.notify_mentions ?? true,
        episodes: data?.notify_episodes ?? true,
        announcements: data?.notify_announcements ?? true,
        follows: data?.notify_follows ?? true,
        email: data?.email_notifications ?? false,
      }}
    />
  );
}