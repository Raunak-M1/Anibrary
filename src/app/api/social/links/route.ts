import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";
import { PLATFORMS, isValidPlatformUrl } from "@/lib/social";

export const runtime = "nodejs";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), platform: z.enum(PLATFORMS), url: z.string().trim().max(300) }),
  z.object({ action: z.literal("remove"), platform: z.enum(PLATFORMS) }),
  z.object({ action: z.literal("reorder"), order: z.array(z.enum(PLATFORMS)).max(10) }),
  z.object({ action: z.literal("hide"), hidden: z.boolean() }),
]);

/** "Also find me" links. The URL is checked here and again by a database trigger. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if (body.action === "remove") {
      const { error } = await sb.from("profile_links").delete().eq("user_id", userId).eq("platform", body.platform);
      return error ? json({ error: "save_failed", message: "Couldn\u2019t remove that link." }, 500) : json({ ok: true });
    }

    if (body.action === "reorder") {
      for (const [i, platform] of body.order.entries()) {
        await sb.from("profile_links").update({ position: i }).eq("user_id", userId).eq("platform", platform);
      }
      return json({ ok: true });
    }

    if (body.action === "hide") {
      const { error } = await sb.from("profile_links").update({ hidden: body.hidden }).eq("user_id", userId);
      return error ? json({ error: "save_failed", message: "Couldn\u2019t update your links." }, 500) : json({ ok: true });
    }

    if (!isValidPlatformUrl(body.platform, body.url)) {
      return json({ error: "bad_url", message: "Use an https link that belongs to that platform." }, 400);
    }

    const { count } = await sb.from("profile_links").select("platform", { count: "exact", head: true }).eq("user_id", userId);
    const { error } = await sb
      .from("profile_links")
      .upsert({ user_id: userId, platform: body.platform, url: body.url.trim(), position: count ?? 0, hidden: false }, { onConflict: "user_id,platform" });
    if (error) {
      const domain = error.message.includes("wrong_domain") || error.message.includes("bad_url");
      return json(
        { error: domain ? "bad_url" : "save_failed", message: domain ? "That link doesn\u2019t belong to that platform." : "Couldn\u2019t save that link." },
        domain ? 400 : 500,
      );
    }
    return json({ ok: true });
  });
}
