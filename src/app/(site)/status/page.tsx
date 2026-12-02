import type { Metadata } from "next";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "System status" };
export const dynamic = "force-dynamic";

/** Live checks only: each line reflects a real query made while rendering this page. No uptime history is invented. */
export default async function StatusPage() {
  const checks: { name: string; ok: boolean; detail: string }[] = [];
  let incident: { active?: boolean; message?: string } = {};
  if (!supabaseConfigured()) {
    checks.push({ name: "Database", ok: false, detail: "Not configured" });
  } else {
    const sb = await createUserClient();
    const t0 = Date.now();
    const [anime, eps, settings] = await Promise.all([
      sb.from("anime").select("id", { count: "exact", head: true }),
      sb.from("episodes").select("id", { count: "exact", head: true }),
      sb.from("site_settings").select("value").eq("key", "incident").maybeSingle(),
    ]);
    const ms = Date.now() - t0;
    checks.push({ name: "Database", ok: !anime.error, detail: anime.error ? "Query failed" : `Responding (${ms} ms)` });
    checks.push({ name: "Catalogue", ok: !anime.error && !eps.error, detail: anime.error || eps.error ? "Unavailable" : `${anime.count ?? 0} titles · ${eps.count ?? 0} published episodes` });
    incident = (settings.data?.value as typeof incident | undefined) ?? {};
  }
  const allOk = checks.every((c) => c.ok);
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">System status</h1>
      <p role="status" className={`mt-3 rounded-xl border p-4 text-sm ${allOk ? "border-lime-400/40 bg-lime-400/10 text-lime-300" : "border-danger/40 bg-danger/10 text-danger"}`}>{allOk ? "All checked systems are operational." : "Some systems are not responding."}</p>
      {incident.active && incident.message && <p role="alert" className="mt-3 rounded-xl border border-line bg-ink-850 p-4 text-sm"><strong>Incident:</strong> {incident.message}</p>}
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-ink-850">
        {checks.map((c) => <li key={c.name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="font-medium">{c.name}</span><span className={c.ok ? "text-lime-400" : "text-danger"}>{c.detail}</span></li>)}
      </ul>
      <p className="mt-4 text-xs text-muted">Checked at {new Date().toUTCString()}. Third-party video hosts are outside our control; if a server fails, try another one in the player.</p>
    </div>
  );
}
