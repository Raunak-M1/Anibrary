import { z } from "zod";
import { clientIp, json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { notifyMentions } from "@/lib/notify";
import { createLimiter } from "@/lib/ratelimit";

export const runtime = "nodejs";

const limiter = createLimiter({ windowMs: 10 * 60_000, max: 12 });
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), episodeId: z.string().uuid(), body: z.string().trim().min(1).max(2000), parentId: z.string().uuid().optional() }),
  z.object({ action: z.literal("delete"), commentId: z.string().uuid() }),
  z.object({ action: z.literal("report"), commentId: z.string().uuid(), reason: z.string().trim().min(3).max(1000) }),
]);

/** Writes use the user's own RLS-bound client: banned/suspended users, unpublished episodes and impersonation are refused by the database. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if (body.action === "create" && !limiter.hit(`${userId}:${clientIp(req)}`).ok)
      return json({ error: "rate_limited", message: "You’re commenting too fast. Try again in a few minutes." }, 429);
    switch (body.action) {
      case "create": {
        const { data, error } = await sb.from("episode_comments").insert({ episode_id: body.episodeId, author_id: userId, parent_id: body.parentId ?? null, body: body.body }).select("id").single();
        if (error || !data) return json({ error: "comment_failed", message: "Couldn’t post your comment. Your account may be restricted." }, 403);
        await notifyMentions(body.body, userId, { title: "a comment under an episode", link: `/watch/${body.episodeId}` });
        return json({ ok: true, id: data.id });
      }
      case "delete": {
        // The database function checks ownership itself (a plain UPDATE cannot soft-delete under RLS).
        const { data, error } = await sb.rpc("delete_own_content", { kind: "episode_comment", target: body.commentId });
        return error || data !== true ? json({ error: "delete_failed", message: "Couldn’t delete the comment." }, 403) : json({ ok: true });
      }
      case "report": {
        const { error } = await sb.from("user_reports").insert({ reporter_id: userId, target_type: "episode_comment", target_id: body.commentId, reason: body.reason });
        if (error?.code === "23505") return json({ ok: true, message: "You already reported this. Thanks." });
        return error ? json({ error: "report_failed", message: "Couldn’t send the report." }, 500) : json({ ok: true, message: "Report sent. Thank you." });
      }
    }
  });
}
