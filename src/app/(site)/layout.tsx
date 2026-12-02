import type { ReactNode } from "react";
import { getOwner } from "@/lib/owner/runtime";
import { getPublicSettings } from "@/lib/site-settings";

/**
 * Maintenance gate for every public page. /login, /admin and /api live OUTSIDE this route group on purpose,
 * so the Owner can always sign in and turn maintenance off. The Owner is verified server-side (DB session), not by cookie presence.
 */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const s = await getPublicSettings();
  if (s.maintenance.enabled && !(await getOwner())) {
    return (
      <div role="status" className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-extrabold">We’ll be right back</h1>
        <p className="mt-3 text-muted">{s.maintenance.message || "ANIBRARY is undergoing maintenance. Please check back soon."}</p>
      </div>
    );
  }
  return <>{children}</>;
}
