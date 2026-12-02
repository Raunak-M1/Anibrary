import { notify } from "@/lib/notify";
import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

/** DELETE-style action sent as POST: sign out of ALL devices (global scope revokes every refresh token). */
export async function POST(req: Request) {
  return withUser(req, z.object({}).passthrough(), async ({ userId, sb }) => {
    const { error } = await sb.auth.signOut({ scope: "global" });
    if (error) return json({ error: "server_error" }, 500);
    await notify(userId, { type: "security", title: "You signed out of all devices", link: "/settings/security" });
    return json({ ok: true });
  });
}
