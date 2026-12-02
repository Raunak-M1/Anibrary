import { beforeAll, describe, expect, it } from "vitest";
import { hashPassword } from "../../src/lib/owner/password.ts";
import { base32Decode, generateTotpSecret, hotp, totpCounter } from "../../src/lib/owner/totp.ts";
import { signToken } from "../../src/lib/owner/token.ts";
import * as S from "../../src/lib/owner/service.ts";

const PASSWORD = "a very long owner passphrase";
const NOW = 1_800_000_000_000;
let config: S.OwnerConfig;
let secret: string;

beforeAll(async () => {
  secret = generateTotpSecret();
  config = {
    email: "me@my-real-domain.test", notificationEmail: "alerts@my-real-domain.test",
    passwordHash: await hashPassword(PASSWORD), totpSecret: secret, sessionSecret: "s".repeat(48), allowNoEmail: false,
  };
});

type Mail = { to: string; subject: string; text: string };
function harness(opts: { withOwner?: boolean; mailer?: "ok" | "fail" | "none"; allowNoEmail?: boolean } = {}) {
  const events: { success: boolean; reason: string; ipHash: string; at: number }[] = [];
  const sessions = new Map<string, { ownerId: string; expiresAt: Date; revokedAt: Date | null }>();
  const mails: Mail[] = [];
  let counter = 0;
  const owner = opts.withOwner === false ? null : { id: "owner-1", email: config.email, lastTotpCounter: 0 };
  const store: S.OwnerStore = {
    async getOwnerByEmail(e) { return owner && e.toLowerCase() === owner.email.toLowerCase() ? { ...owner, lastTotpCounter: counter } : null; },
    async countFailures(since, ip) {
      const f = events.filter((e) => !e.success && e.reason !== "alert_sent" && e.at >= since);
      return { ip: f.filter((e) => e.ipHash === ip).length, global: f.length };
    },
    async recordEvent(e) { events.push({ success: e.success, reason: e.reason, ipHash: e.ipHash, at: NOW }); },
    async advanceTotpCounter(_id, c) { if (c <= counter) return false; counter = c; return true; },
    async createSession(s) { sessions.set(s.jti, { ownerId: s.ownerId, expiresAt: s.expiresAt, revokedAt: null }); },
    async getSession(j) { return sessions.get(j) ?? null; },
    async revokeSession(j) { const s = sessions.get(j); if (s) s.revokedAt = new Date(NOW); },
    async failureAlertSentSince(since) { return events.some((e) => e.reason === "alert_sent" && e.at >= since); },
    async audit() {},
  };
  const mailer: S.Mailer | null =
    opts.mailer === "none" ? null
    : opts.mailer === "fail" ? { async send() { throw new Error("smtp down"); } }
    : { async send(to, subject, text) { mails.push({ to, subject, text }); } };
  const deps: S.Deps = { store, mailer, config: { ...config, allowNoEmail: opts.allowNoEmail ?? false } };
  return { deps, sessions, mails, events };
}
const ctx = (ip = "203.0.113.7", now = NOW): S.Ctx => ({ ip, userAgent: "TestBrowser/1.0", now });
const currentCode = (now = NOW) => hotp(base32Decode(secret), totpCounter(now));
const login = async (d: S.Deps, ip = "203.0.113.7") => (await S.startOwnerLogin(d, { identifier: config.email, password: PASSWORD }, ctx(ip))) as { status: string; pendingToken: string };

describe("owner identifier routing", () => {
  it("only selects the login path; placeholder configs are never treated as an owner", () => {
    expect(S.isOwnerIdentifier(config, "ME@my-real-domain.test")).toBe(true);
    expect(S.isOwnerIdentifier(config, "someuser")).toBe(false);
    expect(S.isOwnerIdentifier({ ...config, email: "owner@example.com" }, "owner@example.com")).toBe(false);
    expect(S.isOwnerIdentifier({ ...config, passwordHash: "YOUR_OWNER_PASSWORD_HASH" }, config.email)).toBe(false);
  });
});

describe("owner login", () => {
  it("password → MFA → alert email → session; then expiry and server-side revocation", async () => {
    const h = harness();
    const s1 = await login(h.deps);
    expect(s1.status).toBe("mfa");
    expect(h.sessions.size).toBe(0); // password alone never creates a session
    const s2 = (await S.completeOwnerLogin(h.deps, { pendingToken: s1.pendingToken, code: currentCode() }, ctx())) as Extract<S.CompleteResult, { status: "ok" }>;
    expect(s2.status).toBe("ok");
    expect(h.mails).toHaveLength(1);
    expect(h.mails[0]!.to).toBe(config.notificationEmail);
    expect(h.mails[0]!.text).toContain("203.0.113.x");
    expect(h.mails[0]!.text.includes(PASSWORD)).toBe(false);
    expect(h.mails[0]!.text.includes(s2.sessionToken)).toBe(false);

    expect((await S.verifyOwnerSession(h.deps, s2.sessionToken, NOW))?.ownerId).toBe("owner-1");
    expect(await S.verifyOwnerSession(h.deps, s2.sessionToken, NOW + S.LIMITS.sessionTtlSec * 1000 + 5000)).toBeNull();
    await S.logoutOwner(h.deps, s2.sessionToken);
    expect(await S.verifyOwnerSession(h.deps, s2.sessionToken, NOW)).toBeNull();
  });

  it("denies a wrong password, and a correct password when no Owner row exists in the database", async () => {
    const h = harness();
    expect((await S.startOwnerLogin(h.deps, { identifier: config.email, password: "wrong wrong wrong" }, ctx())).status).toBe("denied");
    const none = harness({ withOwner: false });
    expect((await S.startOwnerLogin(none.deps, { identifier: config.email, password: PASSWORD }, ctx())).status).toBe("denied");
  });

  it("never yields a session from a bad, missing, tampered or expired MFA step", async () => {
    const h = harness();
    const ip = "198.51.100.1";
    const s1 = await login(h.deps, ip);
    expect((await S.completeOwnerLogin(h.deps, { pendingToken: s1.pendingToken, code: "000000" }, ctx(ip))).status).toBe("denied");
    expect((await S.completeOwnerLogin(h.deps, { pendingToken: undefined, code: currentCode() }, ctx(ip))).status).toBe("denied");
    expect((await S.completeOwnerLogin(h.deps, { pendingToken: s1.pendingToken + "x", code: currentCode() }, ctx(ip))).status).toBe("denied");
    expect((await S.completeOwnerLogin(h.deps, { pendingToken: s1.pendingToken, code: currentCode() }, ctx(ip, NOW + 6 * 60_000))).status).toBe("denied");
    expect(h.sessions.size).toBe(0);
  });

  it("rejects TOTP replay", async () => {
    const h = harness();
    const a = await login(h.deps, "192.0.2.1");
    expect((await S.completeOwnerLogin(h.deps, { pendingToken: a.pendingToken, code: currentCode() }, ctx("192.0.2.1"))).status).toBe("ok");
    const b = await login(h.deps, "192.0.2.2");
    expect((await S.completeOwnerLogin(h.deps, { pendingToken: b.pendingToken, code: currentCode() }, ctx("192.0.2.2"))).status).toBe("denied");
  });

  it("locks out per IP even for the right password, sends one failure alert per window, then unlocks", async () => {
    const h = harness();
    const ip = "198.51.100.9";
    for (let i = 0; i < 5; i++) {
      expect((await S.startOwnerLogin(h.deps, { identifier: config.email, password: "nope nope nope nope" }, ctx(ip))).status).toBe("denied");
    }
    expect((await S.startOwnerLogin(h.deps, { identifier: config.email, password: PASSWORD }, ctx(ip))).status).toBe("rate_limited");
    expect(h.mails.filter((m) => m.subject.includes("failed"))).toHaveLength(1);
    expect((await S.startOwnerLogin(h.deps, { identifier: config.email, password: PASSWORD }, ctx(ip, NOW + S.LIMITS.windowMs + 1000))).status).toBe("mfa");
  });

  it("caps failures globally across many IPs", async () => {
    const h = harness({ mailer: "none" });
    for (let i = 0; i < 30; i++) await S.startOwnerLogin(h.deps, { identifier: config.email, password: "nope nope nope nope" }, ctx(`10.0.${i}.1`));
    expect((await S.startOwnerLogin(h.deps, { identifier: config.email, password: PASSWORD }, ctx("10.9.9.9"))).status).toBe("rate_limited");
  });

  it("fails closed when the security email cannot be sent (only an explicit dev flag overrides)", async () => {
    const broken = harness({ mailer: "fail" });
    const s1 = await login(broken.deps);
    expect((await S.completeOwnerLogin(broken.deps, { pendingToken: s1.pendingToken, code: currentCode() }, ctx())).status).toBe("email_failed");
    expect(broken.sessions.size).toBe(0);

    const none = harness({ mailer: "none" });
    const s2 = await login(none.deps);
    expect((await S.completeOwnerLogin(none.deps, { pendingToken: s2.pendingToken, code: currentCode() }, ctx())).status).toBe("email_failed");

    const dev = harness({ mailer: "none", allowNoEmail: true });
    const s3 = await login(dev.deps);
    expect((await S.completeOwnerLogin(dev.deps, { pendingToken: s3.pendingToken, code: currentCode() }, ctx())).status).toBe("ok");
  });

  it("does not accept a pending token as a session, nor a validly-signed token that has no database session", async () => {
    const h = harness();
    const s1 = await login(h.deps);
    expect(await S.verifyOwnerSession(h.deps, s1.pendingToken, NOW)).toBeNull();
    const forged = signToken({ purpose: "owner-session", jti: "x".repeat(24), iat: 1, exp: 2e9 }, config.sessionSecret);
    expect(await S.verifyOwnerSession(h.deps, forged, NOW)).toBeNull();
  });
});
