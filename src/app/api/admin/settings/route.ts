import { z } from "zod";
import { TAGS, bust } from "@/lib/cache";
import { audit } from "@/lib/admin/audit";
import { withOwner } from "@/lib/admin/guard";
import { validateSetting } from "@/lib/admin/settings";
import { json } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const Body = z.object({ key: z.string().max(40), value: z.unknown() });

export async function POST(req: Request) {
  return withOwner(req, Body, async ({ owner, body }) => {
    const v = validateSetting(body.key, body.value);
    if (!v.ok) return json({ error: "validation", message: v.error }, 422);
    // Every editable setting is public-by-design (branding, banners, SEO…); secrets never live in site_settings.
    const { error } = await createAdminClient().from("site_settings").upsert({ key: body.key, value: v.value, is_public: true, updated_at: new Date().toISOString() }, { onConflict: "key" });
    await audit(owner, { action: "settings.update", entity: "site_settings", entityId: body.key, result: error ? "error" : "success" });
    if (!error) bust(TAGS.settings);
    return error ? json({ error: "save_failed", message: "Couldn’t save the setting." }, 500) : json({ ok: true });
  });
}
