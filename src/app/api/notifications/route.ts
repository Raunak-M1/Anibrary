import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";
const Body = z.object({ action: z.enum(["read", "read_all", "delete"]), id: z.string().uuid().optional() });

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const now = new Date().toISOString();
    if (body.action === "read_all") {
      const { error } = await sb.from("notifications").update({ read_at: now }).eq("user_id", userId).is("read_at", null);
      return error ? json({ error: "save_failed" }, 500) : json({ ok: true });
    }
    if (!body.id) return json({ error: "invalid_request" }, 400);
    const q = body.action === "read" ? sb.from("notifications").update({ read_at: now }).eq("id", body.id).eq("user_id", userId) : sb.from("notifications").delete().eq("id", body.id).eq("user_id", userId);
    const { error } = await q;
    return error ? json({ error: "save_failed" }, 500) : json({ ok: true });
  });
}
