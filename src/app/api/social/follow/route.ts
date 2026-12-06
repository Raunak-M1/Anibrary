import { z } from "zod";
import { json } from "@/lib/http";
import { notify } from "@/lib/notify";
import { withUser } from "@/lib/player/api";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const Body = z.object({ userId: z.string().uuid(), follow: z.boolean() });

const MESSAGES: Record<string, { status: number; message: string }> = {
  self_follow: { status: 400, message: "You can\u2019t follow yourself." },
  no_such_member: { status: 404, message: "That member is no longer available." },
  rate_limited: { status: 429, message: "Too many follows. Try again in a little while." },
  login_required: { status: 401, message: "Please log in." },
};

/** Follow or unfollow. The database function is idempotent and rate-limited, so a double tap is harmless. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    const { data, error } = await sb.rpc("set_follow", { target: body.userId, want: body.follow });
    if (error) {
      const key = Object.keys(MESSAGES).find((k) => error.message.includes(k));
      const m = key ? MESSAGES[key]! : { status: 500, message: "Couldn\u2019t save that." };
      return json({ error: key ?? "save_failed", message: m.message }, m.status);
    }

    const row = (Array.isArray(data) ? data[0] : data) as { following: boolean; followers: number } | null;
    const following = row?.following ?? body.follow;

    if (following && body.follow) {
      const admin = createAdminClient();
      const { data: me } = await admin.from("profiles").select("display_name,username").eq("id", userId).maybeSingle();
      const who = (me?.display_name as string | undefined) ?? "Someone";
      await notify(body.userId, {
        type: "follow",
        title: `${who} started following you`,
        link: me?.username ? `/profile/${me.username as string}` : "/notifications",
        dedupeKey: `follow:${userId}:${body.userId}`,
      });
    }

    return json({ ok: true, following, followers: row?.followers ?? 0 });
  });
}
