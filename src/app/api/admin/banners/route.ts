import { z } from "zod";
import { json, sameOrigin } from "@/lib/http";
import { requireOwnerApi } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const Body = z.object({ userId: z.string().uuid(), approve: z.boolean() });
const publicBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`;

/** Owner approves or rejects a queued profile banner. Every action is written to the audit log. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  const owner = await requireOwnerApi();
  if (!owner) return json({ error: "forbidden" }, 403);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_request" }, 400);
  const { userId, approve } = parsed.data;

  const db = createAdminClient();
  const { data: row } = await db.from("profile_banner_queue").select("path").eq("user_id", userId).maybeSingle();
  if (!row) return json({ error: "not_found", message: "Nothing is waiting for this member." }, 404);
  const path = row.path as string;

  if (!approve) {
    await db.storage.from("banners-pending").remove([path]);
    await db.from("profile_banner_queue").delete().eq("user_id", userId);
    await db.from("audit_log").insert({ action: "banner.reject", entity: "profiles", entity_id: userId }).select().maybeSingle();
    return json({ ok: true, approved: false });
  }

  const file = await db.storage.from("banners-pending").download(path);
  if (file.error || !file.data) return json({ error: "read_failed", message: "Couldn\u2019t read the queued image." }, 502);

  const bytes = new Uint8Array(await file.data.arrayBuffer());
  const contentType = path.endsWith(".png") ? "image/png" : path.endsWith(".webp") ? "image/webp" : "image/jpeg";
  const up = await db.storage.from("banners").upload(path, bytes, { contentType, upsert: true, cacheControl: "31536000" });
  if (up.error) return json({ error: "upload_failed", message: "Couldn\u2019t publish the image." }, 502);

  const url = `${publicBase()}/banners/${path}`;
  const { error } = await db.from("profiles").update({ banner_url: url }).eq("id", userId);
  if (error) {
    await db.storage.from("banners").remove([path]);
    return json({ error: "save_failed", message: "Couldn\u2019t save the banner." }, 500);
  }

  await db.storage.from("banners-pending").remove([path]);
  await db.from("profile_banner_queue").delete().eq("user_id", userId);
  await db.from("audit_log").insert({ action: "banner.approve", entity: "profiles", entity_id: userId }).select().maybeSingle();
  return json({ ok: true, approved: true, url });
}
