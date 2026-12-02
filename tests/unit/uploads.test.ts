import { describe, expect, it } from "vitest";
import { avatarPath, detectImageType, isOwnAvatarUrl, validateImageUpload } from "../../src/lib/uploads.ts";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 2]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 9, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
const bytes = (s: string) => new TextEncoder().encode(s);

describe("image type detection", () => {
  it("recognises PNG, JPEG and WebP from the bytes", () => {
    expect(detectImageType(PNG)).toBe("png");
    expect(detectImageType(JPG)).toBe("jpeg");
    expect(detectImageType(WEBP)).toBe("webp");
  });
  it("rejects SVG, HTML, GIF, scripts and too-short input however they are named", () => {
    expect(detectImageType(bytes('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(detectImageType(bytes("<!doctype html><html></html>"))).toBeNull();
    expect(detectImageType(bytes("GIF89a......."))).toBeNull();
    expect(detectImageType(Uint8Array.from([0x89, 0x50]))).toBeNull();
    expect(detectImageType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]))).toBeNull(); // RIFF but AVI
  });
});

describe("upload validation", () => {
  it("accepts a small valid image and returns the extension", () => {
    expect(validateImageUpload(JPG, { maxBytes: 100 })).toEqual({ ok: true, type: "jpeg", mime: "image/jpeg", ext: "jpg" });
  });
  it("refuses empty, oversized and wrong-type files", () => {
    expect(validateImageUpload(new Uint8Array(0), { maxBytes: 100 })).toEqual({ ok: false, reason: "empty" });
    expect(validateImageUpload(PNG, { maxBytes: 5 })).toEqual({ ok: false, reason: "too_large" });
    expect(validateImageUpload(bytes("<svg></svg>........"), { maxBytes: 100 })).toEqual({ ok: false, reason: "bad_type" });
  });
  it("honours a narrower allow-list", () => {
    expect(validateImageUpload(PNG, { maxBytes: 100, allowed: ["webp"] })).toEqual({ ok: false, reason: "bad_type" });
  });
});

describe("avatar paths", () => {
  const base = "https://abc.supabase.co/storage/v1/object/public";
  const uid = "11111111-1111-4111-8111-111111111111";
  it("always puts the file under the user's own folder", () => { expect(avatarPath(uid, "x", "webp")).toBe(`${uid}/x.webp`); });
  it("recognises only the user's own avatar URLs", () => {
    expect(isOwnAvatarUrl(`${base}/avatars/${uid}/x.webp`, uid, base)).toBe(true);
    expect(isOwnAvatarUrl(`${base}/avatars/22222222-2222-4222-8222-222222222222/x.webp`, uid, base)).toBe(false);
    expect(isOwnAvatarUrl(`${base}/avatars/${uid}/../other/x.webp`, uid, base)).toBe(false);
    expect(isOwnAvatarUrl(`${base}/avatars/${uid}/a/b.webp`, uid, base)).toBe(false);
    expect(isOwnAvatarUrl("https://evil.example/avatars/x.webp", uid, base)).toBe(false);
    expect(isOwnAvatarUrl(null, uid, base)).toBe(false);
  });
});
