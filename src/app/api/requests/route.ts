import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { createLimiter } from "@/lib/ratelimit";
import { requestKey } from "@/lib/validation";

export const runtime = "nodejs";
const limiter = createLimiter({ windowMs: 60 * 60_000, max: 5 });
const Body = z.object({ title: z.string().trim().min(2).max(200), notes: z.string().trim().max(1000).optional() });

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if (!requestKey(body.title)) return json({ error: "invalid_request", message: "Enter a title with letters or numbers." }, 400);
    if (!limiter.hit(userId).ok) return json({ error: "rate_limited", message: "You can send 5 requests per hour." }, 429);
    // Duplicate check against the generated title_key column (readable by everyone).
    const { data: dup } = await sb.from("anime_requests").select("id,title,status").eq("title_key", requestKey(body.title)).limit(1);
    if (dup && dup.length > 0) return json({ error: "duplicate", message: `“${dup[0]!.title}” has already been requested (${dup[0]!.status}).` }, 409);
    const { error } = await sb.from("anime_requests").insert({ user_id: userId, title: body.title, notes: body.notes || null });
    return error ? json({ error: "save_failed", message: "Couldn’t send your request." }, 500) : json({ ok: true, message: "Request received. Thank you!" });
  }, { feature: "requests" });
}
