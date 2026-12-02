import { describe, expect, it } from "vitest";
import { buildThread, extractMentions, normalizeTags } from "../../src/lib/community-text.ts";

describe("mentions", () => {
  it("finds unique @usernames, lower-cased", () => {
    expect(extractMentions("hi @Alice and @bob_1, also @alice again")).toEqual(["alice", "bob_1"]);
  });
  it("ignores emails, short names, long names and glued words", () => {
    expect(extractMentions("mail me at a@example.com or @ab or @" + "x".repeat(21) + " or foo@bar_baz")).toEqual([]);
    expect(extractMentions("@@alice")).toEqual([]);
  });
  it("caps the number of mentions", () => {
    expect(extractMentions("@aaa @bbb @ccc @ddd @eee @fff @ggg", 5)).toHaveLength(5);
  });
});

describe("tags", () => {
  it("turns free text into lowercase slugs, dropping bad and duplicate ones", () => {
    expect(normalizeTags(["One Piece!", "one-piece", "  Spoilers ", "x", "###"])).toEqual(["one-piece", "spoilers"]);
  });
  it("accepts a comma list and caps at five", () => {
    expect(normalizeTags("aa, bb, cc, dd, ee, ff, gg")).toEqual(["aa", "bb", "cc", "dd", "ee"]);
  });
  it("copes with nothing", () => { expect(normalizeTags(undefined)).toEqual([]); expect(normalizeTags([])).toEqual([]); });
});

describe("comment threads", () => {
  const c = (id: string, parentId: string | null) => ({ id, parentId });
  it("nests replies under their parent in order", () => {
    const t = buildThread([c("a", null), c("b", "a"), c("c", null), c("d", "a")]);
    expect(t.map((x) => x.id)).toEqual(["a", "c"]);
    expect(t[0]!.children.map((x) => x.id)).toEqual(["b", "d"]);
    expect(t[0]!.children[0]!.depth).toBe(1);
  });
  it("shows a reply to a hidden or deleted parent as a top-level comment", () => {
    const t = buildThread([c("b", "gone"), c("c", "b")]);
    expect(t.map((x) => x.id)).toEqual(["b"]);
    expect(t[0]!.children.map((x) => x.id)).toEqual(["c"]);
  });
  it("never nests deeper than the limit: deeper replies sit beside the last level", () => {
    const t = buildThread([c("1", null), c("2", "1"), c("3", "2"), c("4", "3"), c("5", "4")], 3);
    const depths = new Map<string, number>();
    const walk = (nodes: typeof t) => nodes.forEach((n) => { depths.set(n.id, n.depth); walk(n.children); });
    walk(t);
    expect(Math.max(...depths.values())).toBe(2);
    expect([...depths.keys()].sort()).toEqual(["1", "2", "3", "4", "5"]); // nothing lost
  });
  it("survives a self-referencing parent", () => { expect(buildThread([c("a", "a")]).map((x) => x.id)).toEqual(["a"]); });
});
