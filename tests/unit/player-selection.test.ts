import { describe, expect, it } from "vitest";
import * as P from "../../src/lib/player/selection.ts";

const langs: P.Language[] = [
  { id: 1, code: "ja", label: "Japanese", sortOrder: 1 },
  { id: 2, code: "hi", label: "Hindi", sortOrder: 2 },
  { id: 3, code: "en", label: "English", sortOrder: 3 },
];
const servers: P.Server[] = [
  { id: "s-hd1", label: "HD-1", sortOrder: 1 },
  { id: "s-hd2", label: "HD-2", sortOrder: 2 },
  { id: "s-multi", label: "Multi-1", sortOrder: 3 },
];
const src = (over: Partial<P.Source> & { id: string; serverId: string }): P.Source => ({
  url: "https://cdn.example.test/x.m3u8", providerType: "hls", enabled: true, priority: 0, qualities: [360, 720], displayLabel: null,
  introStart: null, introEnd: null, outroStart: null, outroEnd: null,
  audio: [{ languageId: 1, kind: "sub", label: null, isDefault: true }], subtitles: [], ...over,
});

describe("server options", () => {
  it("lists only servers that have a usable source for this episode", () => {
    const sources = [
      src({ id: "a", serverId: "s-hd1" }),
      src({ id: "b", serverId: "s-hd2", enabled: false }),                   // disabled source
      src({ id: "c", serverId: "s-multi", url: "http://insecure.test/x" }),  // non-https
      src({ id: "d", serverId: "s-hd2", providerType: "dash" }),             // provider this player cannot play
    ];
    expect(P.buildServerOptions(servers, sources).map((o) => o.server.label)).toEqual(["HD-1"]);
  });

  it("never lists a server just because it exists globally", () => {
    expect(P.buildServerOptions(servers, [])).toEqual([]);
  });

  it("orders by sort order and picks the highest-priority source per server", () => {
    const sources = [
      src({ id: "late", serverId: "s-hd2", priority: 5 }), src({ id: "early", serverId: "s-hd2", priority: 1 }),
      src({ id: "x", serverId: "s-hd1" }),
    ];
    const opts = P.buildServerOptions(servers, sources);
    expect(opts.map((o) => o.server.label)).toEqual(["HD-1", "HD-2"]);
    expect(opts[1]!.sourceId).toBe("early");
  });
});

describe("language options keep audio and subtitles distinct", () => {
  const source = src({
    id: "m", serverId: "s-multi",
    audio: [{ languageId: 1, kind: "sub", label: null, isDefault: true }, { languageId: 2, kind: "dub", label: null, isDefault: false }],
    subtitles: [{ languageId: 3, label: null, fileUrl: null, isDefault: true }, { languageId: 2, label: null, fileUrl: null, isDefault: false }],
  });
  const opts = P.buildLanguageOptions(source, langs);

  it("offers dub audio as its own option and never turns a subtitle language into audio", () => {
    expect(opts.filter((o) => o.audioKind === "dub").map((o) => o.label)).toEqual(["Hindi (Dub)"]);
    // English has a subtitle track but no audio track → no English audio option may exist
    expect(opts.some((o) => o.audioLanguageId === 3)).toBe(false);
  });

  it("offers the original audio once per subtitle track", () => {
    const subs = opts.filter((o) => o.audioKind === "sub").map((o) => o.label);
    expect(subs).toContain("Japanese audio · English subs");
    expect(subs).toContain("Japanese audio · Hindi subs");
  });

  it("drops tracks whose language is disabled/unknown", () => {
    const only = P.buildLanguageOptions(source, langs.filter((l) => l.id !== 2));
    expect(only.some((o) => o.audioLanguageId === 2)).toBe(false);
    expect(only.some((o) => o.subtitleLanguageId === 2)).toBe(false);
  });

  it("offers a plain Sub option when original audio has no subtitle tracks", () => {
    const o = P.buildLanguageOptions(src({ id: "p", serverId: "s-hd1" }), langs);
    expect(o.map((x) => x.label)).toEqual(["Japanese (Sub)"]);
  });
});

describe("resolvePlayback and saved preferences", () => {
  const sources = [
    src({ id: "a", serverId: "s-hd1" }),
    src({ id: "m", serverId: "s-multi", audio: [{ languageId: 1, kind: "sub", label: null, isDefault: true }, { languageId: 2, kind: "dub", label: null, isDefault: false }] }),
  ];

  it("applies a saved server and language when still available", () => {
    const r = P.resolvePlayback(servers, sources, langs, { serverId: "s-multi", audioLanguageId: 2, audioKind: "dub" });
    expect(r.server?.id).toBe("s-multi");
    expect(r.language?.label).toBe("Hindi (Dub)");
    expect(r.notes).toEqual([]);
  });

  it("falls back, with a note, when the saved server is unavailable or disabled for this episode", () => {
    const r = P.resolvePlayback(servers, sources, langs, { serverId: "s-hd2" });
    expect(r.server?.id).toBe("s-hd1");
    expect(r.notes.join(" ")).toMatch(/server/);
  });

  it("never applies a stale preference pointing at a disabled source", () => {
    const disabled = [src({ id: "a", serverId: "s-hd1" }), src({ id: "m", serverId: "s-multi", enabled: false })];
    const r = P.resolvePlayback(servers, disabled, langs, { serverId: "s-multi" });
    expect(r.server?.id).toBe("s-hd1");
  });

  it("falls back to a valid language, with a note, when the saved one is missing", () => {
    const r = P.resolvePlayback(servers, sources, langs, { serverId: "s-hd1", audioLanguageId: 2, audioKind: "dub" });
    expect(r.language?.audioKind).toBe("sub");
    expect(r.notes.join(" ")).toMatch(/language/);
  });

  it("an explicit user choice beats saved preferences", () => {
    const r = P.resolvePlayback(servers, sources, langs, { serverId: "s-multi", audioLanguageId: 2, audioKind: "dub" }, { serverId: "s-hd1" });
    expect(r.server?.id).toBe("s-hd1");
  });

  it("returns an empty result (not fake options) when nothing is playable", () => {
    const r = P.resolvePlayback(servers, [src({ id: "z", serverId: "s-hd1", enabled: false })], langs, {});
    expect(r.server).toBeNull();
    expect(r.source).toBeNull();
    expect(r.servers).toEqual([]);
  });

  it("exposes exactly the declared qualities, sorted", () => {
    const r = P.resolvePlayback(servers, [src({ id: "a", serverId: "s-hd1", qualities: [720, 360] })], langs, {});
    expect(r.qualities).toEqual([360, 720]);
    expect(src({ id: "q", serverId: "s-hd1", qualities: [] }).qualities).toEqual([]);
  });
});

describe("quality choice", () => {
  it("never selects a quality that is not declared", () => {
    expect(P.pickQuality([360, 720], 1080)).toBe(720);
    expect(P.pickQuality([480, 720], 240)).toBe(480);
    expect(P.pickQuality([360, 720], null)).toBe(720);
    expect(P.pickQuality([], 720)).toBeNull();
  });
});

describe("skip intro/outro use configured timestamps only", () => {
  it("rejects missing, reversed, negative and out-of-range windows", () => {
    expect(P.skipWindow(null, null)).toBeNull();
    expect(P.skipWindow(10, null)).toBeNull();
    expect(P.skipWindow(50, 20)).toBeNull();
    expect(P.skipWindow(-1, 20)).toBeNull();
    expect(P.skipWindow(10, 2000, 1400)).toBeNull();
    expect(P.skipWindow(10, 90, 1400)).toEqual({ start: 10, end: 90 });
  });

  it("prefers source timestamps, falls back to episode timestamps, otherwise none", () => {
    const ep = { introStart: 5, introEnd: 60, outroStart: null, outroEnd: null, duration: 1400 };
    const none = { introStart: null, introEnd: null, outroStart: null, outroEnd: null };
    expect(P.effectiveSkips(ep, { ...none, introStart: 10, introEnd: 70 }).intro).toEqual({ start: 10, end: 70 });
    expect(P.effectiveSkips(ep, none).intro).toEqual({ start: 5, end: 60 });
    expect(P.effectiveSkips(ep, none).outro).toBeNull();
  });
});

describe("progress and resume", () => {
  it("records nothing without real playback data", () => {
    expect(P.progressUpdate(0, 1400)).toBeNull();
    expect(P.progressUpdate(Number.NaN, 1400)).toBeNull();
    expect(P.progressUpdate(30, -5)).toBeNull();
  });
  it("marks completed at 90% and clamps to duration", () => {
    expect(P.progressUpdate(1300, 1400)).toEqual({ position: 1300, duration: 1400, completed: true });
    expect(P.progressUpdate(100, 1400)?.completed).toBe(false);
    expect(P.progressUpdate(5000, 1400)?.position).toBe(1400);
  });
  it("resumes only mid-episode", () => {
    expect(P.resumePosition(300, 1400, false)).toBe(300);
    expect(P.resumePosition(3, 1400, false)).toBe(0);
    expect(P.resumePosition(1395, 1400, false)).toBe(0);
    expect(P.resumePosition(900, 1400, true)).toBe(0);
    expect(P.resumePosition(null, 1400, false)).toBe(0);
  });
});

describe("next episode", () => {
  const eps = [{ id: "e2", number: 2 }, { id: "e1", number: 1 }, { id: "e3", number: 3 }];
  it("returns the following episode by number, and null at the end", () => {
    expect(P.nextEpisode({ id: "e1" }, eps)?.id).toBe("e2");
    expect(P.nextEpisode({ id: "e3" }, eps)).toBeNull();
    expect(P.nextEpisode({ id: "missing" }, eps)).toBeNull();
  });
});

describe("languages that live on another server", () => {
  const servers = [{ id: "s1", label: "HD-1", sortOrder: 1 }, { id: "s2", label: "HD-2", sortOrder: 2 }];
  const sub = src({ id: "a", serverId: "s1", audio: [{ languageId: 1, kind: "sub", label: null, isDefault: true }], subtitles: [] });
  const dub = src({ id: "b", serverId: "s2", audio: [{ languageId: 2, kind: "dub", label: null, isDefault: true }], subtitles: [] });
  it("lists a separate dub stream under the server that has it", () => {
    const r = P.resolvePlayback(servers, [sub, dub], langs, {});
    expect(r.languages.map((l) => l.label)).toEqual(["Japanese (Sub)"]);
    expect(r.elsewhere.map((e) => `${e.option.label}@${e.serverLabel}`)).toEqual(["Hindi (Dub)@HD-2"]);
  });
  it("switching to it resolves to the other server and that language", () => {
    const e = P.resolvePlayback(servers, [sub, dub], langs, {}).elsewhere[0]!;
    const r = P.resolvePlayback(servers, [sub, dub], langs, {}, { serverId: e.serverId, languageKey: e.option.key });
    expect([r.server?.id, r.language?.audioKind]).toEqual(["s2", "dub"]);
    expect(r.elsewhere.length).toBe(1); // the sub stream is now the "elsewhere" one
  });
  it("lists nothing when every server offers the same languages", () => {
    const sub2 = src({ id: "c", serverId: "s2", audio: [{ languageId: 1, kind: "sub", label: null, isDefault: true }], subtitles: [] });
    expect(P.resolvePlayback(servers, [sub, sub2], langs, {}).elsewhere.length).toBe(0);
  });
});

describe("default subtitle language", () => {
  const source = src({
    id: "m", serverId: "s-multi",
    audio: [{ languageId: 1, kind: "sub", label: null, isDefault: true }],
    subtitles: [{ languageId: 3, label: null, fileUrl: null, isDefault: true }, { languageId: 2, label: null, fileUrl: null, isDefault: false }],
  });
  const opts = P.buildLanguageOptions(source, langs);
  it("picks the default subtitle when there is no saved audio choice", () => {
    expect(P.pickLanguage(opts, { subtitleLanguageId: 2 }, source)?.label).toBe("Japanese audio · Hindi subs");
  });
  it("ignores a default subtitle this source does not have", () => {
    const only = P.buildLanguageOptions({ ...source, subtitles: [{ languageId: 3, label: null, fileUrl: null, isDefault: true }] }, langs);
    expect(P.pickLanguage(only, { subtitleLanguageId: 2 }, source)?.label).toBe("Japanese audio · English subs");
  });
  it("a saved audio choice still wins", () => {
    const dubSource = { ...source, audio: [...source.audio, { languageId: 2, kind: "dub" as const, label: null, isDefault: false }] };
    const o = P.buildLanguageOptions(dubSource, langs);
    expect(P.pickLanguage(o, { audioLanguageId: 2, audioKind: "dub", subtitleLanguageId: 3 }, dubSource)?.label).toBe("Hindi (Dub)");
  });
});
