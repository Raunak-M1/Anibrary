import { z } from "zod";
import { clientIp, json } from "@/lib/http";
import { normalizeTags } from "@/lib/community-text";
import { notify, notifyMentions } from "@/lib/notify";
import { withUser } from "@/lib/player/api";
import { createLimiter } from "@/lib/ratelimit";
import { isHttpsUrl } from "@/lib/validation";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const postLimiter = createLimiter({ windowMs: 10 * 60_000, max: 8 });
const text = (max: number) => z.string().trim().min(1).max(max);
const optUrl = z.string().trim().max(500).refine((v) => v === "" || isHttpsUrl(v), "Links must start with https://").optional();

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("post"), title: z.string().trim().min(3).max(140), body: text(10000), categoryId: z.number().int().positive().nullable().optional(), linkUrl: optUrl, tags: z.array(z.string().max(40)).max(10).optional() }),
  z.object({ action: z.literal("comment"), postId: z.string().uuid(), body: text(4000), parentId: z.string().uuid().optional() }),
  z.object({ action: z.literal("react"), postId: z.string().uuid(), kind: z.enum(["like", "love", "laugh", "wow", "sad"]).nullable() }),
  z.object({ action: z.literal("report"), targetType: z.enum(["post", "comment"]), targetId: z.string().uuid(), reason: z.string().trim().min(3).max(1000) }),
  z.object({ action: z.literal("delete"), targetType: z.enum(["post", "comment"]), targetId: z.string().uuid() }),
]);

/** All writes go through the user's own RLS-bound client: locked/hidden posts, banned users and impersonation are refused by the database. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if ((body.action === "post" || body.action === "comment") && !postLimiter.hit(`${userId}:${clientIp(req)}`).ok)
      return json({ error: "rate_limited", message: "You’re posting too fast. Try again in a few minutes." }, 429);

    switch (body.action) {
      case "post": {
        const { data, error } = await sb.from("community_posts").insert({ author_id: userId, title: body.title, body: body.body, category_id: body.categoryId ?? null, link_url: body.linkUrl || null }).select("id").single();
        if (error || !data) return json({ error: "post_failed", message: "Couldn’t publish your post. Your account may be restricted." }, 403);
        // Tags and mentions are extras: the post is already published if either fails.
        const tags = normalizeTags(body.tags);
        if (tags.length) await sb.from("post_tags").insert(tags.map((tag) => ({ post_id: data.id, tag })));
        await notifyMentions(`${body.title}\n${body.body}`, userId, { title: body.title, link: `/community/${data.id}` });
        return json({ ok: true, id: data.id });
      }
      case "comment": {
        const { data, error } = await sb.from("post_comments").insert({ post_id: body.postId, author_id: userId, parent_id: body.parentId ?? null, body: body.body }).select("id").single();
        if (error || !data) return json({ error: "comment_failed", message: "Couldn’t post your comment. The thread may be locked." }, 403);
        // Notify the post author (not yourself). Author id is read server-side, never taken from the client.
        const db = createAdminClient();
        const { data: post } = await db.from("community_posts").select("author_id,title").eq("id", body.postId).maybeSingle();
        const link = `/community/${body.postId}`;
        let parentAuthor: string | null = null;
        if (body.parentId) {
          const { data: parent } = await db.from("post_comments").select("author_id").eq("id", body.parentId).eq("post_id", body.postId).maybeSingle();
          parentAuthor = (parent?.author_id as string | undefined) ?? null;
          if (parentAuthor && parentAuthor !== userId) await notify(parentAuthor, { type: "reply", title: "Someone replied to your comment", body: String(post?.title ?? ""), link });
        }
        if (post && post.author_id !== userId && post.author_id !== parentAuthor) await notify(post.author_id as string, { type: "reply", title: "New comment on your post", body: String(post.title), link });
        await notifyMentions(body.body, userId, { title: String(post?.title ?? "a post"), link });
        return json({ ok: true, id: data.id });
      }
      case "react": {
        const q = body.kind === null
          ? await sb.from("post_reactions").delete().eq("post_id", body.postId).eq("user_id", userId)
          : await sb.from("post_reactions").upsert({ post_id: body.postId, user_id: userId, kind: body.kind }, { onConflict: "post_id,user_id" });
        return q.error ? json({ error: "react_failed", message: "Couldn’t save your reaction." }, 403) : json({ ok: true });
      }
      case "report": {
        const { error } = await sb.from("user_reports").insert({ reporter_id: userId, target_type: body.targetType, target_id: body.targetId, reason: body.reason });
        if (error?.code === "23505") return json({ ok: true, message: "You already reported this. Thanks — we’re looking at it." });
        return error ? json({ error: "report_failed", message: "Couldn’t send the report." }, 500) : json({ ok: true, message: "Report sent. Thank you." });
      }
      case "delete": {
        // Soft delete of your own content via a definer function that checks ownership itself.
        // (A plain UPDATE of deleted_at is rejected by RLS because the new row no longer satisfies the SELECT policy.)
        const { data, error } = await sb.rpc("delete_own_content", { kind: body.targetType === "post" ? "post" : "comment", target: body.targetId });
        return error || data !== true ? json({ error: "delete_failed" }, 403) : json({ ok: true });
      }
    }
  }, { feature: "community" });
}
