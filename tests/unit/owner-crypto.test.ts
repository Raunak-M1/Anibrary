import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../src/lib/owner/password.ts";
import { base32Decode, generateTotpSecret, hotp, totpCounter, verifyTotp } from "../../src/lib/owner/totp.ts";
import { signToken, verifyToken } from "../../src/lib/owner/token.ts";

describe("TOTP", () => {
  it("matches the RFC 4226 Appendix D test vectors", () => {
    const secret = Buffer.from("12345678901234567890");
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    expected.forEach((code, i) => expect(hotp(secret, i)).toBe(code));
  });

  it("accepts ±1 step, rejects outside the window and malformed input", () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const code = hotp(base32Decode(secret), totpCounter(now));
    expect(verifyTotp(secret, code, now)).toBe(totpCounter(now));
    expect(verifyTotp(secret, code, now + 30_000)).toBe(totpCounter(now));
    expect(verifyTotp(secret, code, now + 120_000)).toBeNull();
    expect(verifyTotp(secret, "12345", now)).toBeNull();
    expect(verifyTotp("not base32!!", "123456", now)).toBeNull();
  });
});

describe("password hashing (scrypt)", () => {
  it("verifies the right password and rejects wrong, missing and placeholder hashes", async () => {
    const hash = await hashPassword("correct horse battery staple");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", hash)).toBe(true);
    expect(await verifyPassword("wrong password here!!", hash)).toBe(false);
    expect(await verifyPassword("anything", undefined)).toBe(false);
    expect(await verifyPassword("anything", "YOUR_OWNER_PASSWORD_HASH")).toBe(false);
  });

  it("refuses short passwords", async () => {
    await expect(hashPassword("short")).rejects.toThrow();
  });
});

describe("signed tokens", () => {
  const secret = "x".repeat(40);
  const now = 1_700_000_000_000;
  const payload = { purpose: "owner-session" as const, jti: "a".repeat(24), iat: 1, exp: Math.floor(now / 1000) + 60 };

  it("verifies valid tokens only for the right purpose, secret and time", () => {
    const t = signToken(payload, secret);
    expect(verifyToken(t, secret, "owner-session", now)).toBeTruthy();
    expect(verifyToken(t, secret, "owner-mfa-pending", now)).toBeNull();
    expect(verifyToken(t, secret, "owner-session", now + 61_000)).toBeNull();
    expect(verifyToken(t + "x", secret, "owner-session", now)).toBeNull();
    expect(verifyToken(t, "y".repeat(40), "owner-session", now)).toBeNull();
  });

  it("refuses to sign with a placeholder or weak secret", () => {
    expect(() => signToken(payload, "YOUR_OWNER_SESSION_SECRET_PLACEHOLDER_X")).toThrow();
    expect(() => signToken(payload, "short")).toThrow();
  });
});
