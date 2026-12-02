import { describe, expect, it } from "vitest";
import { validateSetting } from "../../src/lib/admin/settings.ts";
import { bucketByDay, topCounts } from "../../src/lib/dashboard.ts";
import { animeJsonLd, safeJsonLd } from "../../src/lib/seo.ts";

describe("new site settings", () => {
  it("an old stored player row (without the new keys) still parses and defaults to showing everything", () => {
    const r = validateSetting("player", { defaultQuality: null, speeds: [1], autoNext: true });
    expect(r.ok).toBe(true);
    if (r.ok) { const v = r.value as Record<string, unknown>; expect(v.showSpeed).toBe(true); expect(v.showQuality).toBe(true); expect(v.showPip).toBe(true); }
  });
  it("an old seo row still parses with an empty OG image", () => {
    const r = validateSetting("seo", { titleSuffix: "X", description: "d", noindex: false });
    expect(r.ok && (r.value as { ogImageUrl: string }).ogImageUrl).toBe("");
  });
  it("OG image and logo must be https", () => {
    expect(validateSetting("seo", { titleSuffix: "X", description: "d", noindex: false, ogImageUrl: "http://x.test/a.png" }).ok).toBe(false);
    expect(validateSetting("seo", { titleSuffix: "X", description: "d", noindex: false, ogImageUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(validateSetting("appearance", { logoUrl: "https://x.test/l.png", footerText: "", hiddenNav: [], cardStyle: "compact" }).ok).toBe(true);
    expect(validateSetting("appearance", { logoUrl: "data:image/png;base64,AAAA", footerText: "", hiddenNav: [], cardStyle: "compact" }).ok).toBe(false);
  });
  it("only hideable links can be hidden (Home and Search cannot)", () => {
    expect(validateSetting("appearance", { logoUrl: "", footerText: "", hiddenNav: ["/news", "/rooms"], cardStyle: "comfortable" }).ok).toBe(true);
    expect(validateSetting("appearance", { logoUrl: "", footerText: "", hiddenNav: ["/"], cardStyle: "comfortable" }).ok).toBe(false);
    expect(validateSetting("appearance", { logoUrl: "", footerText: "", hiddenNav: ["/search"], cardStyle: "comfortable" }).ok).toBe(false);
  });
  it("features: unknown keys are rejected and missing keys default to on", () => {
    const ok = validateSetting("features", { community: false });
    expect(ok.ok).toBe(true);
    if (ok.ok) { const v = ok.value as Record<string, boolean>; expect(v.community).toBe(false); expect(v.rooms).toBe(true); }
    expect(validateSetting("features", { community: false, admin: false }).ok).toBe(false);
  });
});

describe("structured data", () => {
  it("escapes </script> so a title cannot break out of the tag", () => {
    const s = safeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(s.includes("</script>")).toBe(false);
    expect(JSON.parse(s).name).toBe("</script><script>alert(1)</script>");
  });
  it("movies are Movie, everything else TVSeries, and only real fields appear", () => {
    expect(animeJsonLd({ title: "A", format: "MOVIE", url: "https://x/a" })["@type"]).toBe("Movie");
    const tv = animeJsonLd({ title: "A", format: "TV", url: "https://x/a", episodeCount: 12, genres: ["Action"] });
    expect(tv["@type"]).toBe("TVSeries"); expect(tv.numberOfEpisodes).toBe(12); expect(tv.genre).toEqual(["Action"]);
    expect("image" in tv).toBe(false); expect("description" in tv).toBe(false);
  });
});

describe("dashboard helpers", () => {
  const now = new Date("2026-12-02T10:00:00Z");
  it("buckets per UTC day, oldest first, zero-filled, ignoring older/invalid dates", () => {
    const r = bucketByDay(["2026-12-02T01:00:00Z", "2026-12-02T23:00:00Z", "2026-12-01T05:00:00Z", "2026-11-01T00:00:00Z", "nope"], 3, now);
    expect(r.map((x) => x.day)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(r.map((x) => x.count)).toEqual([0, 1, 2]);
  });
  it("topCounts sorts by count then name and trims to n", () => {
    expect(topCounts(["b", "a", "b", "c", "a", "d"], 2)).toEqual([{ key: "a", count: 2 }, { key: "b", count: 2 }]);
  });
});

import { navFor } from "../../src/lib/nav.ts";
describe("navFor", () => {
  const on = { community: true, news: true, rooms: true };
  it("shows everything by default", () => expect(navFor([], on).map((n) => n.href)).toEqual(["/", "/search", "/schedule", "/community", "/library", "/news", "/rooms"]));
  it("hides what the Owner hid, and never Home or Search", () => {
    const h = navFor(["/news", "/"], on).map((n) => n.href);
    expect(h).not.toContain("/news"); expect(h).toContain("/");
  });
  it("a switched-off feature disappears from the header", () => {
    const h = navFor([], { ...on, community: false, rooms: false }).map((n) => n.href);
    expect(h).not.toContain("/community"); expect(h).not.toContain("/rooms"); expect(h).toContain("/news");
  });
});
