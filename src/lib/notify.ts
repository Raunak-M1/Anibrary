import "server-only";
import { extractMentions } from "./community-text";
import { createAdminClient } from "./supabase/admin";

type Type = "reply" | "mention" | "support" | "reminder" | "announcement" | "security" | "episode" | "follow";
type PrefCol = "notify_community" | "notify_mentions" | "notify_episodes" | "notify_announcements" | "notify_follows";
/** Which preference column can silence each type. Support, security and reminder messages are always delivered. */
export const PREFERENCE_FOR: Partial<Record<Type, PrefCol>> = { reply: "notify_community", mention: "notify_mentions", episode: "notify_episodes", announcement: "notify_announcements", follow: "notify_follows" };

/** Creates an in-app notification. Uses the service role because users cannot insert notifications for others. Honours the user's notification switches. Never throws. */
export async function notify(userId: string, n: { type: Type; title: string; body?: string; link?: string; dedupeKey?: string }) {
  try {
    const db = createAdminClient();
    const col = PREFERENCE_FOR[n.type];
    if (col) {
      const { data } = await db.from("user_preferences").select(col).eq("user_id", userId).maybeSingle();
      if (data && (data as unknown as Record<string, boolean>)[col] === false) return;
    }
    const { error } = await db.from("notifications").insert({ user_id: userId, type: n.type, title: n.title.slice(0, 140), body: n.body?.slice(0, 300) ?? null, link: n.link && n.link.startsWith("/") ? n.link : null, dedupe_key: n.dedupeKey ?? null });
    void error; // a duplicate dedupe key is expected and harmless
  } catch { /* notifications are best-effort */ }
}

/** Notify members @mentioned in a text. Only real, active members are notified; the author never notifies themselves. */
export async function notifyMentions(text: string, authorId: string, where: { title: string; link: string }) {
  try {
    const names = extractMentions(text);
    if (names.length === 0) return;
    const db = createAdminClient();
    const { data } = await db.from("profiles").select("id,username").in("username", names).eq("status", "active");
    const { data: me } = await db.from("profiles").select("display_name").eq("id", authorId).maybeSingle();
    const who = (me?.display_name as string | undefined) ?? "Someone";
    for (const p of data ?? []) {
      if (p.id === authorId) continue;
      await notify(p.id as string, { type: "mention", title: `${who} mentioned you`, body: where.title, link: where.link });
    }
  } catch { /* best-effort */ }
}
