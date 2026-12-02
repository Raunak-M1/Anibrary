import { describe, expect, it } from "vitest";
import { followAction, parseInvite, targetPosition } from "../../src/lib/rooms.ts";

describe("targetPosition", () => {
  it("does not advance while paused", () => expect(targetPosition({ position: 30, playing: false, ageMs: 9000 }, 5000)).toBe(30));
  it("adds database age and time since receipt while playing", () => expect(targetPosition({ position: 30, playing: true, ageMs: 1500 }, 500)).toBe(32));
  it("never goes negative and ignores negative ages", () => expect(targetPosition({ position: 0, playing: true, ageMs: -500, }, -9)).toBe(0));
});
describe("followAction", () => {
  const room = { position: 100, playing: true, ageMs: 0 };
  it("does nothing when within the drift window", () => expect(followAction({ position: 101.5, playing: true }, room, 0)).toBeNull());
  it("seeks when too far behind", () => { const a = followAction({ position: 90, playing: true }, room, 0); expect(a?.position).toBe(100); expect(a?.playing).toBe(true); });
  it("starts playing when the host plays", () => expect(followAction({ position: 100, playing: false }, room, 0)?.playing).toBe(true));
  it("pauses when the host pauses", () => expect(followAction({ position: 100, playing: true }, { ...room, playing: false }, 0)?.playing).toBe(false));
});
describe("parseInvite", () => {
  const code = "A".repeat(20) + "-_9";
  it("takes a full link", () => expect(parseInvite(`https://example.com/rooms/join/${code}`)).toBe(code));
  it("takes a bare code", () => expect(parseInvite(`  ${code} `)).toBe(code));
  it("takes a link with a query or trailing slash", () => { expect(parseInvite(`https://x/rooms/join/${code}/`)).toBe(code); expect(parseInvite(`https://x/rooms/join/${code}?a=1`)).toBe(code); });
  it("rejects short or odd input", () => { expect(parseInvite("abc")).toBeNull(); expect(parseInvite("")).toBeNull(); expect(parseInvite(`${code}<script>`)).toBeNull(); });
});
