import { describe, expect, it } from "vitest";
import { RESOURCES, emptyValues, resourceByKey, schemaFor, validateValues } from "../../src/lib/admin/resources.ts";
import { SETTING_KEYS, validateSetting } from "../../src/lib/admin/settings.ts";

const ok = (r: string, mode: "create" | "update", v: unknown) => validateValues(resourceByKey(r)!, mode, v);
const UUID = "123e4567-e89b-42d3-a456-426614174000";

describe("admin registry", () => {
  it("never exposes protected tables", () => {
    const tables = RESOURCES.map((r) => r.table);
    for (const forbidden of ["owner_accounts", "owner_sessions", "admin_audit_logs", "login_events", "profiles", "user_preferences", "notifications"]) expect(tables.includes(forbidden)).toBe(false);
  });
  it("has unique keys and every list column is a declared field or the pk", () => {
    expect(new Set(RESOURCES.map((r) => r.key)).size).toBe(RESOURCES.length);
    for (const r of RESOURCES) for (const c of r.listCols) expect(r.fields.some((f) => f.name === c) || c === r.pk).toBe(true);
  });
  it("rejects unknown columns (no mass assignment)", () => {
    const r = ok("languages", "create", { code: "ja", label: "Japanese", enabled: true, sort_order: 1, id: 99 });
    expect(r.ok).toBe(false);
    expect(ok("anime", "update", { title: "X", is_demo: true, created_at: "2020-01-01" }).ok).toBe(false);
  });
  it("validates anime slugs, https URLs and enums", () => {
    const base = { ...emptyValues(resourceByKey("anime")!), title: "A", slug: "a-b" };
    const clean = { title: "A", slug: "a-b", format: "TV", status: "FINISHED", is_featured: false };
    expect(ok("anime", "create", clean).ok).toBe(true);
    expect(ok("anime", "create", { ...clean, slug: "Bad Slug" }).ok).toBe(false);
    expect(ok("anime", "create", { ...clean, poster_url: "http://x.test/a.png" }).ok).toBe(false);
    expect(ok("anime", "create", { ...clean, poster_url: "javascript:alert(1)" }).ok).toBe(false);
    expect(ok("anime", "create", { ...clean, poster_url: "https://x.test/a.png" }).ok).toBe(true);
    expect(ok("anime", "create", { ...clean, format: "BOOK" }).ok).toBe(false);
    expect(base.title).toBe("A");
  });
  it("treats empty optional values as null and requires required ones", () => {
    const r = ok("anime", "create", { title: "A", slug: "a", format: "TV", status: "FINISHED", is_featured: false, studio: "", release_year: null });
    expect(r.ok && r.data.studio).toBe(null);
    expect(ok("anime", "create", { title: "", slug: "a", format: "TV", status: "FINISHED", is_featured: false }).ok).toBe(false);
  });
  it("requires an authorization note for video sources and https URLs", () => {
    const v = { episode_id: UUID, server_id: UUID, url: "https://cdn.test/a.m3u8", provider_type: "hls", enabled: true, priority: 0, qualities: [720], authorization_note: "Licensed by owner" };
    expect(ok("sources", "create", v).ok).toBe(true);
    expect(ok("sources", "create", { ...v, authorization_note: "" }).ok).toBe(false);
    expect(ok("sources", "create", { ...v, url: "http://cdn.test/a.m3u8" }).ok).toBe(false);
    expect(ok("sources", "create", { ...v, qualities: [999] }).ok).toBe(false);
  });
  it("requires intro/outro timestamps as ordered pairs", () => {
    const v = { episode_id: UUID, server_id: UUID, url: "https://cdn.test/a.mp4", provider_type: "mp4", enabled: true, priority: 0, authorization_note: "ok" };
    expect(ok("sources", "create", { ...v, intro_start: 10, intro_end: 90 }).ok).toBe(true);
    expect(ok("sources", "create", { ...v, intro_start: 10 }).ok).toBe(false);
    expect(ok("sources", "create", { ...v, intro_start: 90, intro_end: 10 }).ok).toBe(false);
    expect(ok("episodes", "create", { season_id: UUID, number: 1, is_published: false, outro_start: 5 }).ok).toBe(false);
  });
  it("blocks re-pointing foreign keys on update", () => {
    expect(ok("episodes", "update", { season_id: UUID }).ok).toBe(false);
    expect(ok("episodes", "update", { title: "New" }).ok).toBe(true);
  });
  it("validates server formats and language codes", () => {
    expect(ok("servers", "create", { label: "HD-1", enabled: true, sort_order: 0, supported_formats: ["hls", "mp4"] }).ok).toBe(true);
    expect(ok("servers", "create", { label: "HD-1", enabled: true, supported_formats: ["rtmp"] }).ok).toBe(false);
    expect(ok("servers", "create", { label: "x".repeat(25), enabled: true }).ok).toBe(false);
  });
  it("normalises datetimes to ISO and rejects garbage", () => {
    const r = ok("news", "create", { title: "T", slug: "t", category: "news", body: "b", published_at: "2026-11-28T10:00:00Z" });
    expect(r.ok && r.data.published_at).toBe("2026-11-28T10:00:00.000Z");
    expect(ok("news", "create", { title: "T", slug: "t", category: "news", body: "b", published_at: "not a date" }).ok).toBe(false);
  });
  it("only allows create/delete where the resource says so", () => {
    expect(resourceByKey("sections")!.canCreate).toBe(false);
    expect(resourceByKey("sections")!.canDelete).toBe(false);
    expect(schemaFor(resourceByKey("sections")!, "update").safeParse({ title: "Trending", key: "x" }).success).toBe(false);
  });
});

describe("site settings validation", () => {
  it("accepts valid values and rejects unknown keys", () => {
    expect(validateSetting("branding", { name: "ANIBRARY", tagline: "t", accent: "#b6ff3b" }).ok).toBe(true);
    expect(validateSetting("secrets", { a: 1 }).ok).toBe(false);
    expect(SETTING_KEYS.includes("branding" as never)).toBe(true);
  });
  it("rejects bad colours (prevents CSS injection) and extra keys", () => {
    expect(validateSetting("branding", { name: "A", tagline: "", accent: "red; background:url(x)" }).ok).toBe(false);
    expect(validateSetting("branding", { name: "A", tagline: "", accent: "#fff" }).ok).toBe(false);
    expect(validateSetting("maintenance", { enabled: true, message: "x", extra: 1 }).ok).toBe(false);
  });
  it("bounds lengths", () => {
    expect(validateSetting("announcement", { enabled: true, text: "x".repeat(301) }).ok).toBe(false);
  });
});
