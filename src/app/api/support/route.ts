import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { createLimiter } from "@/lib/ratelimit";

export const runtime = "nodejs";
const limiter = createLimiter({ windowMs: 60 * 60_000, max: 10 });
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), category: z.enum(["account", "playback", "billing", "bug", "feedback", "other"]), subject: z.string().trim().min(3).max(140), body: z.string().trim().min(1).max(5000) }),
  z.object({ action: z.literal("reply"), ticketId: z.string().uuid(), body: z.string().trim().min(1).max(5000) }),
]);

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if (!limiter.hit(userId).ok) return json({ error: "rate_limited", message: "Too many messages. Try again later." }, 429);
    if (body.action === "open") {
      const { data: t, error } = await sb.from("support_tickets").insert({ user_id: userId, category: body.category, subject: body.subject }).select("id").single();
      if (error || !t) return json({ error: "save_failed", message: "Couldn’t open the ticket." }, 500);
      const { error: e2 } = await sb.from("support_messages").insert({ ticket_id: t.id, author_id: userId, body: body.body, from_staff: false });
      if (e2) return json({ error: "save_failed", message: "Couldn’t save your message." }, 500);
      return json({ ok: true, id: t.id });
    }
    const { error } = await sb.from("support_messages").insert({ ticket_id: body.ticketId, author_id: userId, body: body.body, from_staff: false });
    return error ? json({ error: "reply_failed", message: "Couldn’t send. The ticket may be closed." }, 403) : json({ ok: true });
  });
}
