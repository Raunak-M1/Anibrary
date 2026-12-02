import { randomUUID } from "node:crypto";
import { z } from "zod";
import { supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { createLimiter } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient, getVerifiedUser } from "@/lib/supabase/server";
import { UPLOAD_MESSAGES, validateImageUpload } from "@/lib/uploads";

export const runtime = "nodejs";
const MAX_BYTES = 1024 * 1024;
const limiter = createLimiter({ windowMs: 60 * 60_000, max: 10 });
const PENDING = "post-images-pending";

/**
 * POST multipart { postId, file }. The picture goes to a PRIVATE bucket and into the Owner's review queue.
 * It is shown publicly only after the Owner approves it (see /api/admin/moderate, action post_image.approve).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  if (!supabaseConfigured()) return json({ error: "setup_required", message: "Storage isn’t configured." }, 503);
  const user = await getVerifiedUser();
  if (!user) return json({ error: "login_required", message: "Sign in to attach a picture." }, 401);
  if (!limiter.hit(`${user.id}:${clientIp(req)}`).ok) return json({ error: "rate_limited", message: "Too many pictures. Try again later." }, 429);

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) return json({ error: "too_large", message: UPLOAD_MESSAGES.too_large }, 413);
  const form = await req.formData().catch(() => null);
  const postId = z.string().uuid().safeParse(form?.get("postId"));
  const file = form?.get("file");
  if (!postId.success || !(file instanceof File)) return json({ error: "invalid_request", message: "Choose a picture first." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateImageUpload(bytes, { maxBytes: MAX_BYTES });
  if (!check.ok) return json({ error: check.reason, message: UPLOAD_MESSAGES[check.reason] }, check.reason === "too_large" ? 413 : 400);

  // Ownership is checked with the user's own client: RLS only returns visible posts, and we also require authorship and an active account.
  const sb = await createUserClient();
  const [{ data: post }, { data: me }] = await Promise.all([
    sb.from("community_posts").select("id,author_id,deleted_at").eq("id", postId.data).maybeSingle(),
    sb.from("my_profile").select("status").maybeSingle(),
  ]);
  if (!post || post.author_id !== user.id || post.deleted_at || me?.status !== "active") return json({ error: "forbidden", message: "You can only add a picture to your own post." }, 403);

  const db = createAdminClient();
  const path = `${postId.data}/${randomUUID()}.${check.ext}`;
  const up = await db.storage.from(PENDING).upload(path, bytes, { contentType: check.mime, upsert: false });
  if (up.error) return json({ error: "upload_failed", message: "Couldn’t store the picture. Please try again." }, 502);
  const { data: old } = await db.from("post_image_queue").select("path").eq("post_id", postId.data).maybeSingle();
  const { error } = await db.from("post_image_queue").upsert({ post_id: postId.data, path, uploaded_by: user.id }, { onConflict: "post_id" });
  if (error) { await db.storage.from(PENDING).remove([path]); return json({ error: "save_failed", message: "Couldn’t queue the picture." }, 500); }
  if (old?.path) await db.storage.from(PENDING).remove([old.path as string]);
  return json({ ok: true, status: "pending", message: "Picture received. It will appear after the site owner approves it." });
}
