/** Pure helpers for Watch2gether (no server-only imports, so tests can run them). */

export interface RoomClock { position: number; playing: boolean; ageMs: number }

/** Where the room is right now: the host's last reported position plus the time that has passed (database-clock age + time since we received it). */
export function targetPosition(room: RoomClock, receivedAgoMs: number): number {
  const extra = room.playing ? Math.max(0, room.ageMs + Math.max(0, receivedAgoMs)) / 1000 : 0;
  return Math.max(0, room.position + extra);
}

/** What a follower must do to match the room, or null when already close enough. Keeps seeks rare so playback is not jerky. */
export function followAction(cur: { position: number; playing: boolean }, room: RoomClock, receivedAgoMs: number, driftSeconds = 2): { position: number; playing: boolean } | null {
  const want = targetPosition(room, receivedAgoMs);
  if (cur.playing === room.playing && Math.abs(cur.position - want) <= driftSeconds) return null;
  return { position: want, playing: room.playing };
}

const CODE_RE = /^[A-Za-z0-9_-]{16,80}$/;
/** Accepts a full invite link or the bare code and returns the code, or null. */
export function parseInvite(input: string): string | null {
  const last = input.trim().split(/[?#]/)[0]!.split("/").filter(Boolean).pop() ?? "";
  return CODE_RE.test(last) ? last : null;
}
