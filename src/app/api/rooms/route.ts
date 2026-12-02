import { randomBytes } from "node:crypto";
import { z } from "zod";
import { json } from "@/lib/http";
import { withUser } from "@/lib/player/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const id = z.string().uuid();
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), episodeId: id.optional() }),
  z.object({ action: z.literal("join"), code: z.string().min(16).max(80).regex(/^[A-Za-z0-9_-]+$/) }),
  z.object({ action: z.literal("state"), roomId: id, since: z.string().datetime().optional() }),
  z.object({ action: z.literal("sync"), roomId: id, position: z.number().min(0).max(86400), playing: z.boolean(), episodeId: id.optional() }),
  z.object({ action: z.literal("chat"), roomId: id, body: z.string().trim().min(1).max(500) }),
  z.object({ action: z.literal("close"), roomId: id }),
  z.object({ action: z.literal("leave"), roomId: id }),
  z.object({ action: z.literal("kick"), roomId: id, userId: id }),
  z.object({ action: z.literal("rotate"), roomId: id }),
]);

/** 32 random bytes → 43 URL-safe characters. Unguessable; the database also enforces length ≥ 16. */
const newCode = () => randomBytes(32).toString("base64url");
const dbMsg = (m: string | undefined) =>
  m?.includes("room_limit") ? "You already have 3 open rooms. Close one first."
  : m?.includes("slow_down") ? "You’re sending messages too fast."
  : m?.includes("episode_unavailable") ? "That episode isn’t available."
  : m?.includes("room_closed") ? "This room is closed." : null;

export async function POST(req: Request) {
  return withUser(req, Body, async ({ userId, body, sb }) => {
    switch (body.action) {
      case "create": {
        const code = newCode();
        const { data, error } = await sb.from("watch_rooms").insert({ host_id: userId, invite_code: code, episode_id: body.episodeId ?? null }).select("id").single();
        if (error || !data) return json({ error: "create_failed", message: dbMsg(error?.message) ?? "Couldn’t create the room." }, 400);
        return json({ ok: true, id: data.id, code });
      }
      case "join": {
        const { data, error } = await sb.rpc("join_room", { code: body.code });
        if (error || !data) return json({ error: "invalid_invite", message: "This invite link isn’t valid any more (closed, full, or wrong)." }, 404);
        return json({ ok: true, id: data });
      }
      case "state": {
        const { data: st } = await sb.rpc("room_state", { room: body.roomId });
        const s = (st as { host_id: string; invite_code: string; episode_id: string | null; position_seconds: number; is_playing: boolean; closed_at: string | null; age_ms: number }[] | null)?.[0];
        if (!s) return json({ error: "not_found" }, 404); // not a member or no such room: same answer
        const [{ data: roster }, { data: msgs }] = await Promise.all([
          sb.rpc("room_roster", { room: body.roomId }),
          (() => {
            let q = sb.from("watch_room_messages").select("id,user_id,body,created_at").eq("room_id", body.roomId);
            q = body.since ? q.gt("created_at", body.since).order("created_at").limit(100) : q.order("created_at", { ascending: false }).limit(50);
            return q;
          })(),
        ]);
        const messages = (body.since ? msgs ?? [] : [...(msgs ?? [])].reverse());
        return json({
          ok: true, me: userId,
          room: { hostId: s.host_id, episodeId: s.episode_id, position: s.position_seconds, playing: s.is_playing, closed: !!s.closed_at, ageMs: Number(s.age_ms) },
          inviteCode: s.host_id === userId ? s.invite_code : undefined, // only the host is shown the code again
          roster: ((roster ?? []) as { user_id: string; username: string; display_name: string; is_host: boolean }[]).map((r) => ({ id: r.user_id, username: r.username, name: r.display_name, host: r.is_host })),
          messages: messages.map((m) => ({ id: m.id as string, userId: m.user_id as string, body: m.body as string, at: m.created_at as string })),
        });
      }
      case "sync": {
        const patch: Record<string, unknown> = { position_seconds: Math.floor(body.position), is_playing: body.playing };
        if (body.episodeId) patch.episode_id = body.episodeId;
        // RLS lets only the host update; a non-host simply matches 0 rows.
        const { data, error } = await sb.from("watch_rooms").update(patch).eq("id", body.roomId).eq("host_id", userId).is("closed_at", null).select("id");
        if (error) return json({ error: "sync_failed", message: dbMsg(error.message) ?? "Couldn’t update the room." }, 400);
        if (!data?.length) return json({ error: "forbidden", message: "Only the host can control playback." }, 403);
        return json({ ok: true });
      }
      case "chat": {
        const { error } = await sb.from("watch_room_messages").insert({ room_id: body.roomId, user_id: userId, body: body.body });
        if (error) return json({ error: "chat_failed", message: dbMsg(error.message) ?? "Couldn’t send that message." }, 400);
        return json({ ok: true });
      }
      case "close": {
        const { data } = await sb.from("watch_rooms").update({ closed_at: new Date().toISOString() }).eq("id", body.roomId).eq("host_id", userId).is("closed_at", null).select("id");
        return data?.length ? json({ ok: true }) : json({ error: "forbidden", message: "Only the host can close the room." }, 403);
      }
      case "leave": {
        await sb.from("watch_room_members").delete().eq("room_id", body.roomId).eq("user_id", userId);
        return json({ ok: true });
      }
      case "kick": {
        if (body.userId === userId) return json({ error: "invalid_request" }, 400);
        const { data } = await sb.from("watch_room_members").delete().eq("room_id", body.roomId).eq("user_id", body.userId).select("user_id");
        return data?.length ? json({ ok: true }) : json({ error: "forbidden", message: "Only the host can remove people." }, 403);
      }
      case "rotate": {
        const code = newCode();
        const { data } = await sb.from("watch_rooms").update({ invite_code: code }).eq("id", body.roomId).eq("host_id", userId).is("closed_at", null).select("id");
        return data?.length ? json({ ok: true, code }) : json({ error: "forbidden", message: "Only the host can change the invite link." }, 403);
      }
    }
  }, { feature: "rooms" });
}
