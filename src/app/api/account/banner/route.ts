import { randomUUID } from "node:crypto";
import { supabaseConfigured } from "@/lib/config";
import { clientIp, json, sameOrigin } from "@/lib/http";
import { createLimiter } from "@/lib/ratelimit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient, getVerifiedUser } from "@/lib/supabase/server";
import { UPLOAD_MESSAGES, validateImageUpload } from "@/lib/uploads";

export const runtime = "nodejs";
const MAX_BYTES = 2 * 1024 * 1024;
const limiter = createLimiter({ windowMs: 60 * 60_000, max: 5 });
const publicBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`;

async function guard(req: Request) {
  if (!sameOrigin(req)) return { res: json({ error: "forbidden" }, 403) };
  if (!supabaseConfigured()) return { res: json({ error: "setup_required", message: "Storage isn\u2019t configured." }, 503) };
  const user = await getVerifiedUser();
  if (!user) return { res: json({ error: "login_required", message: "Log in to change your banner." }, 401) };
  const { data: p } = await (await createUserClient()).from("my_profile").select("status,banner_url").maybeSingle();
  if (!p || p.status !== "active") return { res: json({ error: "restricted", message: "Your account can\u2019t change its banner right now." }, 403) };
  return { user, bannerUrl: (p.banner_url as string | null) ?? null };
}

/**
 * POST multipart/form-data { file }. The type is read from the file's bytes, never from its name.
 * The image lands in a PRIVATE queue and is published only after the Owner approves it.
 */
export async function POST(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  if (!limiter.hit(`${g.user.id}:${clientIp(req)}`).ok) {
    return json({ error: "rate_limited", message: "Too many uploads. Try again later." }, 429);
  }

  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BYTES + 64 * 1024) return json({ error: "too_large", message: UPLOAD_MESSAGES.too_large }, 413);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "invalid_request", message: "Choose an image first." }, 400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateImageUpload(bytes, { maxBytes: MAX_BYTES });
  if (!check.ok) return json({ error: check.reason, message: UPLOAD_MESSAGES[check.reason] }, check.reason === "too_large" ? 413 : 400);

  const db = createAdminClient();
  const path = `${g.user.id}/${randomUUID()}.${check.ext}`;
  const up = await db.storage.from("banners-pending").upload(path, bytes, { contentType: check.mime, upsert: false });
  if (up.error) return json({ error: "upload_failed", message: "Couldn\u2019t store the image. Please try again." }, 502);

  const { data: old } = await db.from("profile_banner_queue").select("path").eq("user_id", g.user.id).maybeSingle();
  if (old?.path) await db.storage.from("banners-pending").remove([old.path as string]);

  const { error } = await db.from("profile_banner_queue").upsert({ user_id: g.user.id, path }, { onConflict: "user_id" });
  if (error) {
    await db.storage.from("banners-pending").remove([path]);
    return json({ error: "save_failed", message: "Couldn\u2019t queue the image." }, 500);
  }
  return json({ ok: true, pending: true });
}

/** Removes the live banner and anything waiting in the queue. */
export async function DELETE(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  const db = createAdminClient();

  const { data: queued } = await db.from("profile_banner_queue").select("path").eq("user_id", g.user.id).maybeSingle();
  if (queued?.path) {
    await db.storage.from("banners-pending").remove([queued.path as string]);
    await db.from("profile_banner_queue").delete().eq("user_id", g.user.id);
  }

  const prefix = `${publicBase()}/banners/${g.user.id}/`;
  if (g.bannerUrl?.startsWith(prefix)) {
    await db.storage.from("banners").remove([g.bannerUrl.slice(`${publicBase()}/banners/`.length)]);
  }
  const { error } = await db.from("profiles").update({ banner_url: null }).eq("id", g.user.id);
  return error ? json({ error: "save_failed", message: "Couldn\u2019t remove your banner." }, 500) : json({ ok: true });
}
