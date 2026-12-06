import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth/session";
import { getOwner } from "@/lib/owner/runtime";
import { getPublicSettings } from "@/lib/site-settings";

/**
 * Maintenance gate for every public page. /login, /admin and /api live OUTSIDE this route group on purpose,
 * so the Owner can always sign in and turn maintenance off. The Owner is verified server-side (DB session), not by cookie presence.
 *
 * It also closes the "ghost account" hole: a signed-in user whose signup never finished (no profile row,
 * typical after a social sign-in) is sent back to the profile step on every visit.
 */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const s = await getPublicSettings();
  if (s.maintenance.enabled && !(await getOwner())) {
    return (
      <div role="status" className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-extrabold">We&rsquo;ll be right back</h1>
        <p className="mt-3 text-muted">{s.maintenance.message || "ANIBRARY is undergoing maintenance. Please check back soon."}</p>
      </div>
    );
  }

  const path = (await headers()).get("x-pathname") ?? "";
  // /signup* is excluded so the profile step itself stays reachable and cannot loop.
  if (!path.startsWith("/signup")) {
    const me = await getMe().catch(() => null);
    if (me && !me.profile) redirect("/signup/profile");
  }

  return <>{children}</>;
}
