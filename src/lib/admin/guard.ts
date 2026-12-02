import "server-only";
import { z } from "zod";
import { json, sameOrigin } from "../http";
import { requireOwnerApi, type OwnerIdentity } from "../owner/runtime";
import { supabaseConfigured } from "../config";

/**
 * Every privileged route handler goes through this: same-origin → Owner session re-verified server-side against the
 * database → body validated. The Owner id comes from the verified session, never from the request.
 */
export async function withOwner<S extends z.ZodType>(
  req: Request, schema: S, handler: (ctx: { owner: OwnerIdentity; body: z.infer<S> }) => Promise<Response>,
): Promise<Response> {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  let owner: OwnerIdentity;
  try { owner = await requireOwnerApi(); } catch (e) { if (e instanceof Response) return json({ error: "unauthorized" }, 401); return json({ error: "server_error" }, 500); }
  if (!supabaseConfigured()) return json({ error: "setup_required" }, 503);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_request", message: "The request was not valid." }, 400);
  try {
    return await handler({ owner, body: parsed.data });
  } catch {
    return json({ error: "server_error", message: "Something went wrong." }, 500);
  }
}
