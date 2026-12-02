import { z } from "zod";
import { TAGS, bust } from "@/lib/cache";
import { audit } from "@/lib/admin/audit";
import { withOwner } from "@/lib/admin/guard";
import { json } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const name = z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N} '&\-.+:]+$/u, "Letters, numbers, spaces and - ' & . + : only");
const Body = z.object({
  animeId: z.string().uuid(),
  genres: z.array(name).max(20),
  tags: z.array(name).max(40),
  related: z.array(z.object({ id: z.string().uuid(), relation: z.enum(["SEQUEL", "PREQUEL", "SIDE_STORY", "SPIN_OFF", "ALTERNATIVE", "RELATED"]) })).max(30),
});

/** Replaces an anime's genres, tags and related titles with exactly the lists sent. Names that do not exist yet are created. */
export async function POST(req: Request) {
  return withOwner(req, Body, async ({ owner, body }) => {
    if (body.related.some((r) => r.id === body.animeId)) return json({ error: "validation", message: "An anime cannot be related to itself." }, 422);
    const db = createAdminClient();
    const ids = async (table: "genres" | "tags", names: string[]): Promise<number[] | null> => {
      const uniq = [...new Map(names.map((n) => [n.toLowerCase(), n])).values()];
      if (uniq.length === 0) return [];
      const { data: have } = await db.from(table).select("id,name");
      const byLower = new Map((have ?? []).map((r) => [(r.name as string).toLowerCase(), r.id as number]));
      const missing = uniq.filter((n) => !byLower.has(n.toLowerCase()));
      if (missing.length) {
        const { data: made, error } = await db.from(table).insert(missing.map((n) => ({ name: n }))).select("id,name");
        if (error) return null;
        for (const r of made ?? []) byLower.set((r.name as string).toLowerCase(), r.id as number);
      }
      return uniq.map((n) => byLower.get(n.toLowerCase())!).filter((x) => x !== undefined);
    };
    const [g, t] = await Promise.all([ids("genres", body.genres), ids("tags", body.tags)]);
    if (!g || !t) return json({ error: "save_failed", message: "Couldn’t create a new genre or tag." }, 500);
    const a = body.animeId;
    const results = await Promise.all([
      db.from("anime_genres").delete().eq("anime_id", a), db.from("anime_tags").delete().eq("anime_id", a), db.from("anime_relations").delete().eq("anime_id", a),
    ]);
    if (results.some((r) => r.error)) { await audit(owner, { action: "anime.links", entity: "anime", entityId: a, result: "error" }); return json({ error: "save_failed", message: "Couldn’t update the lists." }, 500); }
    const inserts = await Promise.all([
      g.length ? db.from("anime_genres").insert(g.map((id) => ({ anime_id: a, genre_id: id }))) : null,
      t.length ? db.from("anime_tags").insert(t.map((id) => ({ anime_id: a, tag_id: id }))) : null,
      body.related.length ? db.from("anime_relations").insert(body.related.map((r) => ({ anime_id: a, related_anime_id: r.id, relation: r.relation }))) : null,
    ]);
    const failed = inserts.some((r) => r?.error);
    await audit(owner, { action: "anime.links", entity: "anime", entityId: a, result: failed ? "error" : "success", detail: { genres: g.length, tags: t.length, related: body.related.length } });
    if (!failed) bust(TAGS.catalog);
    return failed ? json({ error: "save_failed", message: "Some links could not be saved. Check that the related anime still exist." }, 500) : json({ ok: true });
  });
}
