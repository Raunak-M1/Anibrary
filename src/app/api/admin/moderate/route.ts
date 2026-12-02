import { z } from "zod";
import { audit } from "@/lib/admin/audit";
import { withOwner } from "@/lib/admin/guard";
import { json } from "@/lib/http";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const id = z.string().uuid();

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("user.status"), userId: id, status: z.enum(["active", "suspended", "banned"]), reason: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("user.delete"), userId: id, confirmUsername: z.string().trim().min(3).max(20) }),
  z.object({ action: z.literal("post.set"), postId: id, op: z.enum(["hide", "unhide", "lock", "unlock", "pin", "unpin", "remove"]) }),
  z.object({ action: z.literal("comment.set"), commentId: id, op: z.enum(["hide", "unhide", "remove"]) }),
  z.object({ action: z.literal("episode_comment.set"), commentId: id, op: z.enum(["hide", "unhide", "remove"]) }),
  z.object({ action: z.literal("post_image.review"), postId: id, op: z.enum(["approve", "reject", "remove"]) }),
  z.object({ action: z.literal("announcement.send"), title: z.string().trim().min(1).max(140), body: z.string().trim().max(300).optional(), link: z.string().trim().max(200).regex(/^\/[A-Za-z0-9\-._~/?=&%#]*$/, "Use a site path such as /news/my-post").optional().or(z.literal("")) }),
  z.object({ action: z.literal("report.set"), reportId: id, status: z.enum(["open", "reviewing", "actioned", "dismissed"]) }),
  z.object({ action: z.literal("request.set"), requestId: id, status: z.enum(["pending", "approved", "rejected", "added"]) }),
  z.object({ action: z.literal("ticket.status"), ticketId: id, status: z.enum(["open", "pending", "resolved", "closed"]) }),
  z.object({ action: z.literal("ticket.reply"), ticketId: id, body: z.string().trim().min(1).max(5000) }),
]);

const POST_OPS = {
  hide: { hidden_at: () => new Date().toISOString() }, unhide: { hidden_at: () => null },
  lock: { is_locked: () => true }, unlock: { is_locked: () => false },
  pin: { is_pinned: () => true }, unpin: { is_pinned: () => false },
  remove: { deleted_at: () => new Date().toISOString() },
} as const;

export async function POST(req: Request) {
  return withOwner(req, Body, async ({ owner, body }) => {
    const db = createAdminClient();
    const done = async (entity: string, entityId: string, detail: Record<string, unknown>, error: unknown) => {
      await audit(owner, { action: body.action, entity, entityId, result: error ? "error" : "success", detail });
      return error ? json({ error: "action_failed", message: "The action failed." }, 500) : json({ ok: true });
    };
    switch (body.action) {
      case "user.status": {
        const { error } = await db.from("profiles").update({ status: body.status, status_reason: body.status === "active" ? null : body.reason ?? null }).eq("id", body.userId);
        if (!error) {
          // A ban also blocks sign-in at the auth layer; suspension only blocks writes (RLS is_active_user).
          const { error: e2 } = await db.auth.admin.updateUserById(body.userId, { ban_duration: body.status === "banned" ? "876000h" : "none" });
          if (e2) return done("profiles", body.userId, { status: body.status, authBan: "failed" }, e2);
        }
        return done("profiles", body.userId, { status: body.status }, error);
      }
      case "user.delete": {
        // Permanent. The Owner must type the exact username; the auth user is deleted and the profile and its data cascade away.
        const { data: p } = await db.from("profiles").select("username").eq("id", body.userId).maybeSingle();
        if (!p) return json({ error: "not_found", message: "That user no longer exists." }, 404);
        if ((p.username as string).toLowerCase() !== body.confirmUsername.toLowerCase()) return json({ error: "mismatch", message: "The username you typed doesn’t match." }, 422);
        const { data: files } = await db.storage.from("avatars").list(body.userId, { limit: 100 });
        const { error } = await db.auth.admin.deleteUser(body.userId);
        if (!error && files?.length) await db.storage.from("avatars").remove(files.map((f) => `${body.userId}/${f.name}`)); // best effort; the account is already gone
        return done("profiles", body.userId, { username: p.username, deleted: true }, error);
      }
      case "post.set": {
        const patch = Object.fromEntries(Object.entries(POST_OPS[body.op]).map(([k, f]) => [k, f()]));
        const { error } = await db.from("community_posts").update(patch).eq("id", body.postId);
        return done("community_posts", body.postId, { op: body.op }, error);
      }
      case "comment.set": {
        const patch = body.op === "hide" ? { hidden_at: new Date().toISOString() } : body.op === "unhide" ? { hidden_at: null } : { deleted_at: new Date().toISOString() };
        const { error } = await db.from("post_comments").update(patch).eq("id", body.commentId);
        return done("post_comments", body.commentId, { op: body.op }, error);
      }
      case "episode_comment.set": {
        const patch = body.op === "hide" ? { hidden_at: new Date().toISOString() } : body.op === "unhide" ? { hidden_at: null } : { deleted_at: new Date().toISOString() };
        const { error } = await db.from("episode_comments").update(patch).eq("id", body.commentId);
        return done("episode_comments", body.commentId, { op: body.op }, error);
      }
      case "post_image.review": {
        const { data: post } = await db.from("community_posts").select("author_id,title,image_url").eq("id", body.postId).maybeSingle();
        if (!post) return json({ error: "not_found" }, 404);
        const link = `/community/${body.postId}`;
        if (body.op === "remove") {
          const { error } = await db.from("community_posts").update({ image_url: null }).eq("id", body.postId);
          const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/post-images/`;
          if (!error && typeof post.image_url === "string" && post.image_url.startsWith(prefix)) await db.storage.from("post-images").remove([post.image_url.slice(prefix.length)]);
          return done("community_posts", body.postId, { op: "image.remove" }, error);
        }
        const { data: q } = await db.from("post_image_queue").select("path").eq("post_id", body.postId).maybeSingle();
        if (!q) return json({ error: "not_found", message: "No picture is waiting for this post." }, 404);
        const path = q.path as string;
        if (body.op === "reject") {
          await db.storage.from("post-images-pending").remove([path]);
          const { error } = await db.from("post_image_queue").delete().eq("post_id", body.postId);
          if (!error) await notify(post.author_id as string, { type: "support", title: "Your picture wasn’t approved", body: String(post.title), link });
          return done("post_image_queue", body.postId, { op: "reject" }, error);
        }
        const file = await db.storage.from("post-images-pending").download(path);
        if (file.error || !file.data) return done("post_image_queue", body.postId, { op: "approve", stage: "download" }, file.error ?? new Error("empty"));
        const publicPath = `${body.postId}/${path.split("/").pop()}`;
        const ext = publicPath.split(".").pop() ?? "webp";
        const up = await db.storage.from("post-images").upload(publicPath, file.data, { contentType: ext === "png" ? "image/png" : ext === "jpg" ? "image/jpeg" : "image/webp", upsert: false });
        if (up.error) return done("post_image_queue", body.postId, { op: "approve", stage: "upload" }, up.error);
        const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/post-images/${publicPath}`;
        const { error } = await db.from("community_posts").update({ image_url: url }).eq("id", body.postId);
        if (!error) {
          await db.from("post_image_queue").delete().eq("post_id", body.postId);
          await db.storage.from("post-images-pending").remove([path]);
          await notify(post.author_id as string, { type: "support", title: "Your picture was approved", body: String(post.title), link });
        }
        return done("community_posts", body.postId, { op: "approve" }, error);
      }
      case "announcement.send": {
        const { data, error } = await db.rpc("broadcast_announcement", { p_title: body.title, p_body: body.body || null, p_link: body.link || null });
        return error ? done("notifications", "announcement", {}, error) : (await audit(owner, { action: body.action, entity: "notifications", entityId: "announcement", result: "success", detail: { recipients: data as number } }), json({ ok: true, recipients: data as number }));
      }
      case "report.set": {
        const { error } = await db.from("user_reports").update({ status: body.status }).eq("id", body.reportId);
        return done("user_reports", body.reportId, { status: body.status }, error);
      }
      case "request.set": {
        const { error } = await db.from("anime_requests").update({ status: body.status }).eq("id", body.requestId);
        return done("anime_requests", body.requestId, { status: body.status }, error);
      }
      case "ticket.status": {
        const { error } = await db.from("support_tickets").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.ticketId);
        return done("support_tickets", body.ticketId, { status: body.status }, error);
      }
      case "ticket.reply": {
        const { data: t } = await db.from("support_tickets").select("user_id,subject").eq("id", body.ticketId).maybeSingle();
        if (!t) return json({ error: "not_found" }, 404);
        const { error } = await db.from("support_messages").insert({ ticket_id: body.ticketId, author_id: null, from_staff: true, body: body.body });
        if (!error) {
          await db.from("support_tickets").update({ status: "pending", updated_at: new Date().toISOString() }).eq("id", body.ticketId);
          await notify(t.user_id as string, { type: "support", title: "Support replied to your ticket", body: String(t.subject), link: `/support/${body.ticketId}` });
        }
        return done("support_messages", body.ticketId, { reply: true }, error);
      }
    }
  });
}
