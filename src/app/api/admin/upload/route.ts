import { randomUUID } from "node:crypto";
import { audit } from "@/lib/admin/audit";
import { sameOrigin, json } from "@/lib/http";
import { requireOwnerApi, type OwnerIdentity } from "@/lib/owner/runtime";
import { supabaseConfigured } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { UPLOAD_MESSAGES, validateImageUpload } from "@/lib/uploads";

export const runtime = "nodejs";
const MAX_BYTES = 3 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ["poster", "backdrop", "logo", "og"] as const;
type Kind = (typeof KINDS)[number];
const publicBase = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-art`;

/**
 * Owner-only multipart upload { kind, animeId?, file }.
 * poster/backdrop: stored under anime/<id>/ and written to the anime row. logo/og: stored under site/ and the URL is returned
 * (the Appearance/SEO form then saves it as a setting). The file type is read from the bytes; the name and declared MIME are ignored.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  let owner: OwnerIdentity;
  try { owner = await requireOwnerApi(); } catch { return json({ error: "unauthorized" }, 401); }
  if (!supabaseConfigured()) return json({ error: "setup_required", message: "Storage isn’t configured." }, 503);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 64 * 1024) return json({ error: "too_large", message: UPLOAD_MESSAGES.too_large }, 413);

  const form = await req.formData().catch(() => null);
  const kind = String(form?.get("kind") ?? "") as Kind;
  const animeId = String(form?.get("animeId") ?? "");
  const file = form?.get("file");
  if (!KINDS.includes(kind) || !(file instanceof File)) return json({ error: "invalid_request", message: "Choose an image first." }, 400);
  const forAnime = kind === "poster" || kind === "backdrop";
  if (forAnime && !UUID.test(animeId)) return json({ error: "invalid_request", message: "Missing anime." }, 400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateImageUpload(bytes, { maxBytes: MAX_BYTES });
  if (!check.ok) return json({ error: check.reason, message: UPLOAD_MESSAGES[check.reason] }, check.reason === "too_large" ? 413 : 400);

  const db = createAdminClient();
  const path = forAnime ? `anime/${animeId}/${kind}-${randomUUID()}.${check.ext}` : `site/${kind}-${randomUUID()}.${check.ext}`;
  const up = await db.storage.from("site-art").upload(path, bytes, { contentType: check.mime, upsert: false, cacheControl: "31536000" });
  if (up.error) return json({ error: "upload_failed", message: "Couldn’t store the image. Is the site-art bucket created?" }, 502);
  const url = `${publicBase()}/${path}`;

  if (forAnime) {
    const { data, error } = await db.from("anime").update({ [kind === "poster" ? "poster_url" : "backdrop_url"]: url }).eq("id", animeId).select("id");
    if (error || !data?.length) { await db.storage.from("site-art").remove([path]); await audit(owner, { action: "upload.art", entity: "anime", entityId: animeId, result: "error", detail: { kind } }); return json({ error: "save_failed", message: "Couldn’t save the image on that anime." }, 500); }
  }
  await audit(owner, { action: "upload.art", entity: forAnime ? "anime" : "site", entityId: forAnime ? animeId : kind, result: "success", detail: { kind, path } });
  return json({ ok: true, url });
}
