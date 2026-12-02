import { randomUUID } from "node:crypto";
import { supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { createLimiter } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient, getVerifiedUser } from "@/lib/supabase/server";
import { UPLOAD_MESSAGES, avatarPath, isOwnAvatarUrl, validateImageUpload } from "@/lib/uploads";

export const runtime = "nodejs";
const MAX_BYTES = 512 * 1024; // the browser shrinks the picture first; this is the server-side hard limit (matches the bucket limit)
const limiter = createLimiter({ windowMs: 10 * 60_000, max: 10 });
const publicBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`;

async function guard(req: Request) {
  if (!sameOrigin(req)) return { res: json({ error: "forbidden" }, 403) };
  if (!supabaseConfigured()) return { res: json({ error: "setup_required", message: "Storage isn’t configured." }, 503) };
  const user = await getVerifiedUser();
  if (!user) return { res: json({ error: "login_required", message: "Sign in to change your picture." }, 401) };
  const { data: p } = await (await createUserClient()).from("my_profile").select("status,avatar_url").maybeSingle();
  if (!p || p.status !== "active") return { res: json({ error: "restricted", message: "Your account can’t change its picture right now." }, 403) };
  return { user, avatarUrl: (p.avatar_url as string | null) ?? null };
}

/** POST multipart/form-data { file }. The type is read from the file's bytes, never from its name or declared MIME type. */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  if (!limiter.hit(`${g.user.id}:${clientIp(req)}`).ok) return json({ error: "rate_limited", message: "Too many uploads. Try again later." }, 429);

  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES + 64 * 1024) return json({ error: "too_large", message: UPLOAD_MESSAGES.too_large }, 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "invalid_request", message: "Choose an image first." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateImageUpload(bytes, { maxBytes: MAX_BYTES });
  if (!check.ok) return json({ error: check.reason, message: UPLOAD_MESSAGES[check.reason] }, check.reason === "too_large" ? 413 : 400);

  const db = createAdminClient();
  const path = avatarPath(g.user.id, randomUUID(), check.ext);
  const up = await db.storage.from("avatars").upload(path, bytes, { contentType: check.mime, upsert: false, cacheControl: "31536000" });
  if (up.error) return json({ error: "upload_failed", message: "Couldn’t store the picture. Please try again." }, 502);
  const url = `${publicBase()}/avatars/${path}`;
  const { error } = await db.from("profiles").update({ avatar_url: url }).eq("id", g.user.id);
  if (error) { await db.storage.from("avatars").remove([path]); return json({ error: "save_failed", message: "Couldn’t save your picture." }, 500); }

  // Remove the previous file only if it really was in this user's own folder.
  if (isOwnAvatarUrl(g.avatarUrl, g.user.id, publicBase())) await db.storage.from("avatars").remove([g.avatarUrl!.slice(`${publicBase()}/avatars/`.length)]);
  return json({ ok: true, url });
}

export async function DELETE(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  const db = createAdminClient();
  const { error } = await db.from("profiles").update({ avatar_url: null }).eq("id", g.user.id);
  if (error) return json({ error: "save_failed", message: "Couldn’t remove your picture." }, 500);
  if (isOwnAvatarUrl(g.avatarUrl, g.user.id, publicBase())) await db.storage.from("avatars").remove([g.avatarUrl!.slice(`${publicBase()}/avatars/`.length)]);
  return json({ ok: true });
}
