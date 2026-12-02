import { SignOutEverywhere } from "@/components/account/SignOutEverywhere";
import { ChangePasswordForm } from "@/components/auth/PasswordForms";
import { requireProfile } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export default async function SecuritySettings() {
  await requireProfile("/settings/security");
  const sb = await createUserClient();
  const { data } = await sb.from("my_security_events").select("id,success,reason,user_agent,created_at").order("created_at", { ascending: false }).limit(15);
  const events = data ?? [];
  return (
    <>
      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">Sessions</h2>
        <p className="mt-1 mb-3 text-sm text-muted">If you used a shared device or suspect someone else has access, end every session. You’ll need to sign in again here too.</p>
        <SignOutEverywhere />
        <p className="mt-3 text-xs text-muted">A per-device session list isn’t available — the authentication provider doesn’t expose one.</p>
      </section>
      <section className="rounded-2xl border border-line bg-ink-850 p-5"><h2 className="mb-3 font-bold">Change password</h2><ChangePasswordForm /></section>
      <section className="rounded-2xl border border-line bg-ink-850 p-5">
        <h2 className="font-bold">Recent sign-in activity</h2>
        {events.length === 0 ? <p className="mt-2 text-sm text-muted">No recorded activity yet.</p> : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {events.map((e) => (
              <li key={e.id as string} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className={e.success ? "text-lime-400" : "text-danger"}>{e.success ? "Signed in" : `Failed attempt${e.reason ? ` · ${e.reason}` : ""}`}</span>
                <span className="max-w-[18rem] truncate text-xs text-muted">{(e.user_agent as string | null) ?? "Unknown device"} · {new Date(e.created_at as string).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
