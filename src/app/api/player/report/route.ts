import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

const Body = z.object({ sourceId: z.string().uuid(), reason: z.string().trim().min(3).max(1000) });

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    // The source must be publicly visible (RLS), so people can't file reports against hidden records.
    const { data: src } = await sb.from("video_sources").select("id").eq("id", body.sourceId).maybeSingle();
    if (!src) return json({ error: "not_found" }, 404);
    const { error } = await sb.from("user_reports").insert({ reporter_id: userId, target_type: "source", target_id: body.sourceId, reason: body.reason });
    if (error?.code === "23505") return json({ ok: true, duplicate: true, message: "You’ve already reported this source. Thanks." });
    if (error) return json({ error: "save_failed" }, 500);
    return json({ ok: true, message: "Thanks — we’ll look into it." });
  });
}
