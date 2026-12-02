import { PrivacyForm } from "@/components/account/PrivacyForm";
import { requireProfile } from "@/lib/auth/session";

export default async function PrivacySettings() {
  const { profile } = await requireProfile("/settings/privacy");
  return <PrivacyForm profile={profile.profile_visibility} watchlist={profile.watchlist_visibility} activity={profile.activity_visibility} />;
}
