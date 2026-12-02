import { describe, expect, it } from "vitest";
import { activeFilterCount, buildQuery, parseFilters, safeTerm } from "../../src/lib/search-params.ts";

describe("search params", () => {
  it("uses safe defaults for an empty query", () => {
    const f = parseFilters({});
    expect([f.q, f.genre, f.sort, f.page, f.audio, f.kind]).toEqual(["", "", "popular", 1, "", ""]);
    expect(f.yearFrom).toBeUndefined();
    expect(buildQuery(f, 1)).toBe("/search");
  });
  it("drops unknown enum values instead of passing them to the database", () => {
    const f = parseFilters({ format: "DROP", status: "x", season: "MONSOON", kind: "both", sort: "evil", audio: "en;--" });
    expect([f.format, f.status, f.season, f.kind, f.audio]).toEqual(["", "", "", "", ""]);
    expect(f.sort).toBe("popular");
  });
  it("bounds numbers and keeps the year range ordered", () => {
    expect(parseFilters({ yearFrom: "1800" }).yearFrom).toBeUndefined();
    expect(parseFilters({ minRating: "11" }).minRating).toBeUndefined();
    expect(parseFilters({ minRating: "0" }).minRating).toBe(0);
    const f = parseFilters({ yearFrom: "2020", yearTo: "2010" });
    expect([f.yearFrom, f.yearTo]).toEqual([2020, 2020]);
    expect(parseFilters({ page: "-3" }).page).toBe(1);
    expect(parseFilters({ page: "2.9" }).page).toBe(2);
  });
  it("keeps old ?year= links working", () => {
    const f = parseFilters({ year: "2024" });
    expect([f.yearFrom, f.yearTo]).toEqual([2024, 2024]);
  });
  it("accepts arrays by taking the first value and trims the text", () => {
    expect(parseFilters({ q: ["  naruto  ", "x"] }).q).toBe("naruto");
    expect(parseFilters({ q: "a".repeat(200) }).q.length).toBe(80);
  });
  it("round-trips filters through the URL", () => {
    const f = parseFilters({ q: "one piece", genre: "Action", audio: "en", kind: "dub", minRating: "7.5", yearFrom: "2000", sort: "rating", page: "3" });
    const url = new URL(buildQuery(f, f.page), "https://x.test");
    expect(parseFilters(Object.fromEntries(url.searchParams))).toEqual(f);
  });
  it("counts only real filters", () => {
    expect(activeFilterCount(parseFilters({ q: "x", sort: "rating", page: "2" }))).toBe(0);
    expect(activeFilterCount(parseFilters({ genre: "Action", tag: "Isekai", minRating: "8", audio: "ja" }))).toBe(4);
  });
  it("strips characters that could break a PostgREST filter", () => {
    expect(safeTerm("a,title.eq.x)")).toBe("a title eq x");
    expect(safeTerm("  Re:Zero  ")).toBe("Re:Zero");
    expect(safeTerm("%_*")).toBe("");
  });
});
