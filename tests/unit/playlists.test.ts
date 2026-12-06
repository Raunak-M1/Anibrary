import { describe, expect, it } from "vitest";
import { animeStatus, progressUpdate, WATCHED_TAIL_SECONDS } from "@/lib/player/selection";
import { PLAYLIST_LIMIT, PLAYLIST_LIMIT_MESSAGE, WATCH_STATUSES, playlistNameSchema } from "@/lib/validation";

describe("the 120-second rule", () => {
  it("marks an episode watched when two minutes or less remain", () => {
    expect(progressUpdate(1320, 1440)?.completed).toBe(true);
    expect(progressUpdate(1440, 1440)?.completed).toBe(true);
  });
  it("leaves it watching when more than two minutes remain", () => {
    expect(progressUpdate(1319, 1440)?.completed).toBe(false);
    expect(progressUpdate(700, 1440)?.completed).toBe(false);
  });
  it("uses 120 seconds exactly", () => {
    expect(WATCHED_TAIL_SECONDS).toBe(120);
  });
  it("without a duration only the ended event completes it", () => {
    expect(progressUpdate(900, null)?.completed).toBe(false);
    expect(progressUpdate(900, null, true)?.completed).toBe(true);
  });
  it("still rejects junk", () => {
    expect(progressUpdate(0, 1440)).toBeNull();
    expect(progressUpdate(100, -5)).toBeNull();
  });
});

describe("automatic anime status", () => {
  it("is watched only when every published episode is done and the show is finished", () => {
    expect(animeStatus(12, 12, "FINISHED")).toBe("watched");
    expect(animeStatus(11, 12, "FINISHED")).toBe("watching");
  });
  it("keeps a releasing show watching even when fully caught up", () => {
    expect(animeStatus(5, 5, "RELEASING")).toBe("watching");
  });
  it("falls back to watching when a new episode appears", () => {
    expect(animeStatus(12, 13, "FINISHED")).toBe("watching");
  });
  it("has no status before anything is watched", () => {
    expect(animeStatus(0, 12, "FINISHED")).toBeNull();
  });
});

describe("playlist rules", () => {
  it("keeps only the two automatic statuses", () => {
    expect([...WATCH_STATUSES]).toEqual(["watching", "watched"]);
  });
  it("limits names to 1-60 characters after trimming", () => {
    expect(playlistNameSchema.safeParse("  ").success).toBe(false);
    expect(playlistNameSchema.safeParse("a".repeat(61)).success).toBe(false);
    expect(playlistNameSchema.safeParse("  Shonen  ").success).toBe(true);
  });
  it("uses the exact limit message", () => {
    expect(PLAYLIST_LIMIT).toBe(100);
    expect(PLAYLIST_LIMIT_MESSAGE).toBe("You have reached the maximum of 100 playlists. Delete some playlists to add a new one.");
  });
});
