import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Cookie-free anon client for public data (settings, sitemap). RLS still applies — it can only see what any guest can. */
export function createAnonClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}
