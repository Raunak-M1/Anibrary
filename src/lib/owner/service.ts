/**
 * Owner (KEY ID) authentication. Independent of Supabase.
 *
 * Login is two steps and BOTH must succeed:
 *   1. identifier + password (scrypt)   → short-lived "MFA pending" token
 *   2. TOTP code                        → server-recorded session + alert email
 * Knowing the Owner email alone grants nothing; it only selects this code path.
 * Every privileged request later re-validates the session against the database (verifyOwnerSession).
 *
 * All I/O is injected (OwnerStore, Mailer) so the logic is unit-testable without Supabase.
 */
import { createHmac, randomBytes } from "node:crypto";
import { verifyPassword } from "./password.ts";
import { base32Decode, verifyTotp } from "./totp.ts";
import { assertSecret, signToken, verifyToken } from "./token.ts";

export interface OwnerRecord { id: string; email: string; lastTotpCounter: number }

export interface OwnerStore {
  getOwnerByEmail(email: string): Promise<OwnerRecord | null>;
  /** Failed owner attempts since `sinceMs`: from this IP, and overall. */
  countFailures(sinceMs: number, ipHash: string): Promise<{ ip: number; global: number }>;
  recordEvent(e: { subjectId: string | null; identifierHash: string; success: boolean; reason: string; ipHash: string; userAgent: string }): Promise<void>;
  /** Atomically move last_totp_counter forward. Returns false if `counter` is not greater (replay). */
  advanceTotpCounter(ownerId: string, counter: number): Promise<boolean>;
  createSession(s: { jti: string; ownerId: string; expiresAt: Date; ipHash: string; userAgent: string }): Promise<void>;
  getSession(jti: string): Promise<{ ownerId: string; expiresAt: Date; revokedAt: Date | null } | null>;
  revokeSession(jti: string): Promise<void>;
  /** True if a failure alert was already emailed within `sinceMs`. */
  failureAlertSentSince(sinceMs: number): Promise<boolean>;
  audit(e: { action: string; result: "success" | "denied" | "error"; detail?: Record<string, unknown>; ownerId?: string }): Promise<void>;
}

export interface Mailer { send(to: string, subject: string, text: string): Promise<void> }

export interface OwnerConfig {
  email: string;
  notificationEmail: string;
  passwordHash: string;
  totpSecret: string;
  sessionSecret: string;
  allowNoEmail: boolean;
}

export interface Ctx { ip: string; userAgent: string; now?: number }
export interface Deps { store: OwnerStore; mailer: Mailer | null; config: OwnerConfig }

export const LIMITS = {
  windowMs: 15 * 60_000,
  perIpFailures: 5,
  globalFailures: 30,
  alertAfterFailures: 3,
  pendingTtlSec: 5 * 60,
  sessionTtlSec: 2 * 60 * 60,
} as const;

export type StartResult =
  | { status: "mfa"; pendingToken: string }
  | { status: "denied" }
  | { status: "rate_limited" }
  | { status: "unconfigured" };

export type CompleteResult =
  | { status: "ok"; sessionToken: string; expiresAt: Date; jti: string }
  | { status: "denied" }
  | { status: "rate_limited" }
  | { status: "email_failed" }
  | { status: "unconfigured" };

const mac = (secret: string, v: string) => createHmac("sha256", secret).update(v).digest("hex");
export const hashIp = (secret: string, ip: string) => mac(secret, `ip:${ip}`).slice(0, 32);
const hashIdentifier = (secret: string, id: string) => mac(secret, `id:${id.trim().toLowerCase()}`).slice(0, 32);

export function isConfigured(c: OwnerConfig): boolean {
  try {
    assertSecret(c.sessionSecret);
    if (!c.email.includes("@") || c.email.startsWith("owner@example")) return false;
    if (!c.passwordHash.startsWith("scrypt$")) return false;
    return base32Decode(c.totpSecret).length >= 10;
  } catch {
    return false;
  }
}

/** Only decides which login path to use. It is NOT an authorisation check. */
export function isOwnerIdentifier(c: OwnerConfig, identifier: string): boolean {
  return isConfigured(c) && identifier.trim().toLowerCase() === c.email.trim().toLowerCase();
}

async function limited(d: Deps, ctx: Ctx, ipHash: string): Promise<boolean> {
  const now = ctx.now ?? Date.now();
  const f = await d.store.countFailures(now - LIMITS.windowMs, ipHash);
  return f.ip >= LIMITS.perIpFailures || f.global >= LIMITS.globalFailures;
}

async function fail(d: Deps, ctx: Ctx, ipHash: string, idHash: string, reason: string, ownerId: string | null) {
  await d.store.recordEvent({ subjectId: ownerId, identifierHash: idHash, success: false, reason, ipHash, userAgent: ctx.userAgent.slice(0, 300) });
  await d.store.audit({ action: "owner.login", result: "denied", detail: { reason }, ...(ownerId ? { ownerId } : {}) });
  const now = ctx.now ?? Date.now();
  const f = await d.store.countFailures(now - LIMITS.windowMs, ipHash);
  if (f.global >= LIMITS.alertAfterFailures && d.mailer && !(await d.store.failureAlertSentSince(now - LIMITS.windowMs))) {
    try {
      await d.mailer.send(
        d.config.notificationEmail,
        "ANIBRARY KEY ID — repeated failed sign-in attempts",
        failureAlertText(f.global, new Date(now)),
      );
      await d.store.recordEvent({ subjectId: ownerId, identifierHash: idHash, success: false, reason: "alert_sent", ipHash, userAgent: "system" });
    } catch {
      /* alert failure must not change the (already denied) response */
    }
  }
}

export async function startOwnerLogin(d: Deps, input: { identifier: string; password: string }, ctx: Ctx): Promise<StartResult> {
  if (!isConfigured(d.config)) return { status: "unconfigured" };
  const now = ctx.now ?? Date.now();
  const ipHash = hashIp(d.config.sessionSecret, ctx.ip);
  const idHash = hashIdentifier(d.config.sessionSecret, input.identifier);
  if (await limited(d, ctx, ipHash)) return { status: "rate_limited" };

  // Always run the password check (constant work), then require the DB owner row.
  const passwordOk = await verifyPassword(input.password, d.config.passwordHash);
  const owner = await d.store.getOwnerByEmail(d.config.email);
  if (!passwordOk || !owner || owner.email.toLowerCase() !== d.config.email.toLowerCase()) {
    await fail(d, ctx, ipHash, idHash, !owner ? "not_bootstrapped" : "bad_password", owner?.id ?? null);
    return { status: "denied" };
  }

  const pendingToken = signToken(
    { purpose: "owner-mfa-pending", jti: randomBytes(18).toString("base64url"), iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + LIMITS.pendingTtlSec },
    d.config.sessionSecret,
  );
  return { status: "mfa", pendingToken };
}

export async function completeOwnerLogin(d: Deps, input: { pendingToken: string | undefined; code: string }, ctx: Ctx): Promise<CompleteResult> {
  if (!isConfigured(d.config)) return { status: "unconfigured" };
  const now = ctx.now ?? Date.now();
  const ipHash = hashIp(d.config.sessionSecret, ctx.ip);
  const idHash = hashIdentifier(d.config.sessionSecret, d.config.email);

  const pending = verifyToken(input.pendingToken, d.config.sessionSecret, "owner-mfa-pending", now);
  if (!pending) return { status: "denied" };
  if (await limited(d, ctx, ipHash)) return { status: "rate_limited" };

  const owner = await d.store.getOwnerByEmail(d.config.email);
  if (!owner) {
    await fail(d, ctx, ipHash, idHash, "not_bootstrapped", null);
    return { status: "denied" };
  }

  const counter = verifyTotp(d.config.totpSecret, input.code.trim(), now);
  if (counter === null) {
    await fail(d, ctx, ipHash, idHash, "bad_mfa", owner.id);
    return { status: "denied" };
  }
  // Replay protection: a code (or an earlier one) that was already accepted cannot be used again.
  if (!(await d.store.advanceTotpCounter(owner.id, counter))) {
    await fail(d, ctx, ipHash, idHash, "mfa_replay", owner.id);
    return { status: "denied" };
  }

  // Security notification FIRST. If it cannot be delivered, no session is created (fail closed).
  const when = new Date(now);
  if (d.mailer) {
    try {
      await d.mailer.send(
        d.config.notificationEmail,
        "ANIBRARY KEY ID — new sign-in",
        successAlertText(when, ctx.ip, ctx.userAgent),
      );
    } catch {
      if (!d.config.allowNoEmail) {
        await d.store.audit({ action: "owner.login", result: "error", detail: { reason: "alert_email_failed" }, ownerId: owner.id });
        return { status: "email_failed" };
      }
    }
  } else if (!d.config.allowNoEmail) {
    await d.store.audit({ action: "owner.login", result: "error", detail: { reason: "email_not_configured" }, ownerId: owner.id });
    return { status: "email_failed" };
  }

  const jti = randomBytes(24).toString("base64url");
  const expiresAt = new Date(now + LIMITS.sessionTtlSec * 1000);
  await d.store.createSession({ jti, ownerId: owner.id, expiresAt, ipHash, userAgent: ctx.userAgent.slice(0, 300) });
  await d.store.recordEvent({ subjectId: owner.id, identifierHash: idHash, success: true, reason: "ok", ipHash, userAgent: ctx.userAgent.slice(0, 300) });
  await d.store.audit({ action: "owner.login", result: "success", ownerId: owner.id });

  const sessionToken = signToken(
    { purpose: "owner-session", jti, iat: Math.floor(now / 1000), exp: Math.floor(expiresAt.getTime() / 1000) },
    d.config.sessionSecret,
  );
  return { status: "ok", sessionToken, expiresAt, jti };
}

/** Run on EVERY privileged request. Signature alone is not enough: the session must still exist and be live. */
export async function verifyOwnerSession(d: Deps, token: string | undefined, nowMs: number = Date.now()): Promise<{ ownerId: string; email: string; jti: string } | null> {
  if (!isConfigured(d.config)) return null;
  const payload = verifyToken(token, d.config.sessionSecret, "owner-session", nowMs);
  if (!payload) return null;
  const s = await d.store.getSession(payload.jti);
  if (!s || s.revokedAt || s.expiresAt.getTime() <= nowMs) return null;
  const owner = await d.store.getOwnerByEmail(d.config.email);
  if (!owner || owner.id !== s.ownerId) return null;
  return { ownerId: owner.id, email: owner.email, jti: payload.jti };
}

export async function logoutOwner(d: Deps, token: string | undefined): Promise<void> {
  const payload = verifyToken(token, d.config.sessionSecret, "owner-session");
  if (payload) {
    await d.store.revokeSession(payload.jti);
    await d.store.audit({ action: "owner.logout", result: "success" });
  }
}

const mask = (ip: string) => (ip.includes(":") ? ip.split(":").slice(0, 3).join(":") + ":…" : ip.split(".").slice(0, 3).join(".") + ".x");

export function successAlertText(when: Date, ip: string, ua: string): string {
  return [
    "A sign-in to the ANIBRARY KEY ID admin panel just completed.",
    "",
    `When:    ${when.toUTCString()}`,
    `Network: ${mask(ip)} (partially masked)`,
    `Device:  ${ua.slice(0, 160) || "unknown"}`,
    "",
    "If this was you, no action is needed.",
    "If this was NOT you:",
    "  1. Rotate OWNER_SESSION_SECRET in your deployment secrets — this signs out every Owner session immediately.",
    "  2. Generate a new password hash and TOTP secret (npm run owner:hash, npm run owner:mfa) and redeploy.",
    "  3. Review the audit log in the admin panel.",
    "",
    "This message never contains passwords, codes or session tokens.",
  ].join("\n");
}

export function failureAlertText(count: number, when: Date): string {
  return [
    `There have been ${count} failed KEY ID sign-in attempts in the last 15 minutes (as of ${when.toUTCString()}).`,
    "Attempts are rate limited and were denied. If this was not you, consider rotating your Owner password and TOTP secret.",
    "You will receive at most one of these alerts per 15 minutes.",
  ].join("\n");
}
