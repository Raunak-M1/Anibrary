import "server-only";
import { z } from "zod";
import type { FeatureKey } from "../admin/settings";
import { supabaseConfigured } from "../config";
import { featureEnabled } from "../features";
import { json, sameOrigin } from "../http";
import { createUserClient, getVerifiedUser } from "../supabase/server";

/**
 * Shared guard for the player's write endpoints: same-origin, configured, and a VERIFIED Supabase user.
 * The user id always comes from the verified session — never from the request body.
 */
export async function withUser<S extends z.ZodType>(
  req: Request, schema: S,
  handler: (ctx: { userId: string; email: string | null; body: z.infer<S>; sb: Awaited<ReturnType<typeof createUserClient>> }) => Promise<Response>,
  opts?: { feature?: FeatureKey },
): Promise<Response> {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (opts?.feature && !(await featureEnabled(opts.feature))) return json({ error: "not_found", message: "This feature is switched off." }, 404);
  if (!supabaseConfigured()) return json({ error: "setup_required" }, 503);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_request" }, 400);
  const user = await getVerifiedUser();
  if (!user) return json({ error: "login_required", message: "Sign in to use this feature." }, 401);
  try {
    return await handler({ userId: user.id, email: user.email ?? null, body: parsed.data, sb: await createUserClient() });
  } catch {
    return json({ error: "server_error" }, 500);
  }
}
