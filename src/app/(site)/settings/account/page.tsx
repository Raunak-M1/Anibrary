import { AvatarForm } from "@/components/account/AvatarForm";
import { DeleteAccountForm, ProfileForm, UsernameForm } from "@/components/account/AccountForms";
import { requireProfile } from "@/lib/auth/session";

export default async function AccountSettings() {
  const { user, profile } = await requireProfile("/settings/account");
  return (
    <>
      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">Email</h2>
        <p className="mt-1 text-sm">{user.email}</p>
        <p className="mt-1 text-xs text-muted">{user.email_confirmed_at ? "Verified by one-time code." : "Not verified."} Email changes aren’t supported yet.</p>
      </section>
      <AvatarForm url={profile.avatar_url} name={profile.display_name} />
      <ProfileForm displayName={profile.display_name} bio={profile.bio ?? ""} />
      <UsernameForm username={profile.username} />
      <p className="text-sm text-muted">Password and sessions are under the <a href="/settings/security" className="text-lime-400 underline">Security</a> tab.</p>
      <DeleteAccountForm />
    </>
  );
}
