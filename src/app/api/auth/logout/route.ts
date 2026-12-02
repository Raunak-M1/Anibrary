import { cookies } from "next/headers";
import { json, sameOrigin } from "@/lib/http";
import { SESSION_COOKIE, PENDING_COOKIE, ownerDeps } from "@/lib/owner/runtime";
import { logoutOwner } from "@/lib/owner/service.ts";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Ends whichever session exists: revokes the Owner session server-side, and/or signs out the Supabase user. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const jar = await cookies();
  const ownerToken = jar.get(SESSION_COOKIE)?.value;
  if (ownerToken) await logoutOwner(ownerDeps(), ownerToken).catch(() => undefined);
  jar.delete(SESSION_COOKIE);
  jar.delete(PENDING_COOKIE);
  if (supabaseConfigured()) {
    const supabase = await createUserClient();
    await supabase.auth.signOut().catch(() => undefined);
  }
  return json({ ok: true });
}
