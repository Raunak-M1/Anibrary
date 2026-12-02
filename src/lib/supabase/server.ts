import { cache } from "react";
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Per-request client acting AS the signed-in user (anon key + their JWT). RLS applies. */
export async function createUserClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          /* called from a Server Component: cookie refresh is handled in route handlers */
        }
      },
    },
  });
}

/**
 * Verified identity. Uses auth.getUser(), which validates the JWT with Supabase Auth —
 * never trust getSession() or any user id sent from the browser.
 */
/** Memoised per server render (React `cache`), so the layout, header and page share one verification round-trip. */
export const getVerifiedUser = cache(async () => {
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.getUser();
  return error || !data.user ? null : data.user;
});
