import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";
const Body = z.object({ scheduleId: z.string().uuid(), on: z.boolean() });

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const q = body.on
      ? await sb.from("schedule_reminders").upsert({ user_id: userId, schedule_id: body.scheduleId }, { onConflict: "user_id,schedule_id" })
      : await sb.from("schedule_reminders").delete().eq("user_id", userId).eq("schedule_id", body.scheduleId);
    return q.error ? json({ error: "save_failed", message: "Couldn’t update the reminder." }, 500) : json({ ok: true });
  });
}
