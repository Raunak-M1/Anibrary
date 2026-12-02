import { requireProfile } from "@/lib/auth/session";

/** Honest status page: no connect button is shown for a service that cannot actually be connected yet. */
export default async function IntegrationSettings() {
  await requireProfile("/settings/integrations");
  return (
    <section className="rounded-2xl border border-line bg-ink-850 p-5">
      <h2 className="font-bold">Connected services</h2>
      <ul className="mt-3 divide-y divide-line">
        {["AniList", "MyAnimeList"].map((n) => (
          <li key={n} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="font-medium">{n}</span>
            <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">Not available yet</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Importing or syncing your list needs the site owner to register an app with the service and turn the integration on. Nothing is shared with these services today, and no connection is stored for your account.</p>
    </section>
  );
}
