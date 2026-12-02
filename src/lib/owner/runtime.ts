import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "../auth/session";
import { ownerConfigFromEnv } from "../config";
import { createMailer } from "../email";
import { createOwnerStore } from "./store";
import { verifyOwnerSession, type Deps } from "./service.ts";

const prod = process.env.NODE_ENV === "production";
// __Host- prefix pins the cookie to this origin and forbids Domain/Path tricks (needs Secure → prod only).
export const SESSION_COOKIE = prod ? "__Host-keyid" : "keyid";
export const PENDING_COOKIE = prod ? "__Host-keyid-mfa" : "keyid-mfa";

export const cookieOpts = (maxAgeSec: number) => ({
  httpOnly: true, secure: prod, sameSite: "strict" as const, path: "/", maxAge: maxAgeSec,
});

export function ownerDeps(): Deps {
  return { store: createOwnerStore(), mailer: createMailer(), config: ownerConfigFromEnv() };
}

export interface OwnerIdentity { ownerId: string; email: string; jti: string }

/** Server-side Owner check. Re-validates against the database on every call. */
export async function getOwner(): Promise<OwnerIdentity | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return await verifyOwnerSession(ownerDeps(), token);
  } catch {
    return null; // any backend failure = not authenticated
  }
}

/** For admin pages/layouts: redirects to the common login page when not the Owner. */
export async function requireOwnerPage(): Promise<OwnerIdentity> {
  const owner = await getOwner();
  if (!owner) {
    // A signed-in member who wandered into /admin gets the "no access" page; anyone else gets the login page (which reveals nothing).
    const member = await getMe().catch(() => null);
    redirect(member?.profile ? "/403" : "/login?next=/admin");
  }
  return owner;
}

/** For admin route handlers / server actions: throws a 401 Response. Call it FIRST in every one. */
export async function requireOwnerApi(): Promise<OwnerIdentity> {
  const owner = await getOwner();
  if (!owner) throw new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
  return owner;
}
