import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";

const Body = z.object({
  postId: z.string().uuid(),
  score: z.number().int().min(1).max(10).nullable(),
});

/** Rate a community post 1-10, change it, or clear it. Rating your own post is refused by RLS. */
export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    if (body.score === null) {
      const { error } = await sb.from("post_ratings").delete().eq("post_id", body.postId).eq("user_id", userId);
      if (error) return json({ error: "save_failed", message: "Couldn\u2019t remove your rating." }, 500);
    } else {
      const { error } = await sb
        .from("post_ratings")
        .upsert({ post_id: body.postId, user_id: userId, score: body.score }, { onConflict: "post_id,user_id" });
      if (error) {
        const own = error.code === "42501" || error.message.includes("policy");
        return json(
          { error: own ? "not_allowed" : "save_failed", message: own ? "You can\u2019t rate your own post." : "Couldn\u2019t save your rating." },
          own ? 403 : 500,
        );
      }
    }

    const { data } = await sb.from("post_rating_summary").select("average,rating_count").eq("post_id", body.postId).maybeSingle();
    return json({ ok: true, average: data?.average ?? null, ratingCount: data?.rating_count ?? 0 });
  });
}
