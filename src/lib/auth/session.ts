import "server-only";
import { redirect } from "next/navigation";
import { supabaseConfigured, ownerConfigFromEnv } from "../config";
import { createUserClient, getVerifiedUser } from "../supabase/server";
import { createAdminClient } from "../supabase/admin";
import { candidateUsernames } from "../usernames.ts";

export interface MyProfile {
  id: string; username: string; display_name: string; age: number | null; bio: string | null; avatar_url: string | null;
  profile_visibility: "public" | "members" | "private"; watchlist_visibility: "public" | "members" | "private"; activity_visibility: "public" | "members" | "private";
  status: "active" | "suspended" | "banned"; points: number; created_at: string;
}

export const MY_PROFILE_COLS = "id,username,display_name,age,bio,avatar_url,profile_visibility,watchlist_visibility,activity_visibility,status,points,created_at";

/** Verified Supabase user + their profile (or null profile if signup was not finished). */
export async function getMe() {
  if (!supabaseConfigured()) return null;
  const user = await getVerifiedUser();
  if (!user) return null;
  const sb = await createUserClient();
  const { data } = await sb.from("my_profile").select(MY_PROFILE_COLS).maybeSingle();
  return { user, profile: (data as MyProfile | null) ?? null };
}

/** For pages that need a finished account. Redirects instead of rendering for guests/half-signed-up users. */
export async function requireProfile(returnTo: string) {
  const me = await getMe();
  if (!me) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  if (!me.profile) redirect("/signup/profile");
  return { user: me.user, profile: me.profile };
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  const c = ownerConfigFromEnv();
  return !!email && !!c.email && email.trim().toLowerCase() === c.email.trim().toLowerCase();
}

/** Up to `n` currently-free variations of `requested`. Reads only usernames — never emails. */
export async function suggestAvailable(requested: string, n = 4): Promise<string[]> {
  const cands = candidateUsernames(requested);
  const { data } = await createAdminClient().from("profiles").select("username").in("username", cands);
  const taken = new Set((data ?? []).map((r) => String(r.username).toLowerCase()));
  return cands.filter((c) => !taken.has(c.toLowerCase())).slice(0, n);
}
