import { describe, expect, it } from "vitest";
import { createLimiter } from "../../src/lib/ratelimit.ts";
import { candidateUsernames } from "../../src/lib/usernames.ts";
import { USERNAME_RE, changePasswordSchema, emailSchema, isHttpsUrl, otpSchema, passwordSchema, profileSchema, resetPasswordSchema, safeNext } from "../../src/lib/validation.ts";

const goodProfile = { name: "Aki", dobDay: 1, dobMonth: 1, dobYear: new Date().getFullYear() - 20, username: "AnimeFan", password: "longpassword1", confirmPassword: "longpassword1" };

describe("validation", () => {
  it("accepts a valid profile and coerces age", () => {
    const r = profileSchema.safeParse(goodProfile);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.dobYear).toBe(new Date().getFullYear() - 20);
  });
  it("rejects under-age, bad username, weak or mismatched passwords", () => {
    expect(profileSchema.safeParse({ ...goodProfile, dobYear: new Date().getFullYear() - 10 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, dobDay: 32 }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, username: "a b" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, username: "ab" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, username: "x".repeat(21) }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, password: "short1", confirmPassword: "short1" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, password: "onlyletterspassword", confirmPassword: "onlyletterspassword" }).success).toBe(false);
    expect(profileSchema.safeParse({ ...goodProfile, confirmPassword: "different1234" }).success).toBe(false);
  });
  it("validates otp, email, password helpers", () => {
    expect(otpSchema.safeParse("123456").success).toBe(true);
    expect(otpSchema.safeParse("12345").success).toBe(false);
    expect(otpSchema.safeParse("12345a").success).toBe(false);
    expect(emailSchema.parse("  USER@Example.COM ")).toBe("user@example.com");
    expect(emailSchema.safeParse("nope").success).toBe(false);
    expect(passwordSchema.safeParse("abcdefghij1").success).toBe(true);
  });
  it("change/reset password rules", () => {
    expect(changePasswordSchema.safeParse({ current: "oldpassword1", next: "newpassword1", confirm: "newpassword1" }).success).toBe(true);
    expect(changePasswordSchema.safeParse({ current: "samepassword1", next: "samepassword1", confirm: "samepassword1" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ current: "oldpassword1", next: "newpassword1", confirm: "nope" }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: "newpassword1", confirm: "newpassword2" }).success).toBe(false);
  });
  it("safeNext blocks open redirects and admin/api targets", () => {
    expect(safeNext("/library")).toBe("/library");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("/admin")).toBe("/");
    expect(safeNext("/api/x")).toBe("/");
    expect(safeNext(null)).toBe("/");
    expect(safeNext("/" + "a".repeat(400))).toBe("/");
  });
  it("isHttpsUrl accepts only clean https URLs", () => {
    expect(isHttpsUrl("https://example.com/x")).toBe(true);
    expect(isHttpsUrl("http://example.com")).toBe(false);
    expect(isHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpsUrl("https://user:pw@example.com")).toBe(false);
    expect(isHttpsUrl("https://localhost")).toBe(false);
    expect(isHttpsUrl("not a url")).toBe(false);
  });
});

describe("username suggestions", () => {
  const fixed = () => 0.5;
  it("produces valid, unique, non-reserved variations that differ from the request", () => {
    const out = candidateUsernames("AnimeFan", fixed);
    expect(out.length).toBeGreaterThanOrEqual(4);
    expect(new Set(out.map((s) => s.toLowerCase())).size).toBe(out.length);
    for (const s of out) { expect(USERNAME_RE.test(s)).toBe(true); expect(s.toLowerCase()).not.toBe("animefan"); }
    expect(out).toContain("AnimeFanX");
    expect(out).toContain("RealAnimeFan");
    expect(out).toContain("AnimeFan_01");
  });
  it("copes with short, long and unsafe input", () => {
    for (const input of ["ab", "x".repeat(40), "!!!", "a b c", ""]) {
      const out = candidateUsernames(input, fixed);
      expect(out.length).toBeGreaterThan(0);
      for (const s of out) expect(USERNAME_RE.test(s)).toBe(true);
    }
  });
  it("never suggests a reserved name", () => {
    for (const s of candidateUsernames("admin", fixed)) expect(["admin", "administrator"].includes(s.toLowerCase())).toBe(false);
  });
});

describe("rate limiter", () => {
  it("blocks after max hits inside the window, then recovers", () => {
    const l = createLimiter({ windowMs: 1000, max: 2 });
    expect(l.hit("k", 0).ok).toBe(true);
    expect(l.hit("k", 10).ok).toBe(true);
    const blocked = l.hit("k", 20);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(980);
    expect(l.hit("other", 20).ok).toBe(true);
    expect(l.hit("k", 1001).ok).toBe(true);
  });
  it("keeps memory bounded", () => {
    const l = createLimiter({ windowMs: 1000, max: 1, maxKeys: 50 });
    for (let i = 0; i < 500; i++) l.hit(`k${i}`, i);
    expect(l.hit("fresh", 600).ok).toBe(true);
  });
});
