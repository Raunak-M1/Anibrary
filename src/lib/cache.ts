import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";

/** Cache tags. Public, viewer-independent data only; anything that depends on who is signed in is never cached here. */
export const TAGS = { settings: "settings", catalog: "catalog" } as const;

/**
 * Caches a loader for `seconds`. The loader must use a cookie-free client (createAnonClient) and must THROW on failure,
 * so a database error is never stored for the next visitor.
 */
export function cachedPublic<T>(key: string, tag: string, seconds: number, loader: () => Promise<T>): () => Promise<T> {
  return unstable_cache(loader, ["anibrary", key], { tags: [tag], revalidate: seconds });
}

/** Called after the Owner saves something, so the change shows up now instead of after the timeout. */
export function bust(tag: string): void {
  try { revalidateTag(tag, "max"); } catch { /* outside a request (tests, scripts): the timeout still refreshes it */ }
}
