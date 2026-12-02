import { createHmac, timingSafeEqual } from "node:crypto";

export type TokenPurpose = "owner-mfa-pending" | "owner-session";

export interface TokenPayload {
  purpose: TokenPurpose;
  /** unique session id, recorded server-side so sessions can be revoked */
  jti: string;
  iat: number; // seconds
  exp: number; // seconds
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function sign(data: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

export function assertSecret(secret: string | undefined): asserts secret is string {
  if (!secret || secret.length < 32 || secret.startsWith("YOUR_")) {
    throw new Error("OWNER_SESSION_SECRET is missing or too weak (need 32+ characters).");
  }
}

export function signToken(payload: TokenPayload, secret: string | undefined): string {
  assertSecret(secret);
  const body = b64url(JSON.stringify(payload));
  return `${body}.${b64url(sign(body, secret))}`;
}

/** Returns the payload only if the signature, purpose and expiry are all valid. */
export function verifyToken(
  token: string | undefined,
  secret: string | undefined,
  purpose: TokenPurpose,
  nowMs: number = Date.now(),
): TokenPayload | null {
  try {
    assertSecret(secret);
    if (!token) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;
    const expected = sign(body, secret);
    const given = Buffer.from(sig, "base64url");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (payload.purpose !== purpose) return null;
    if (typeof payload.exp !== "number" || payload.exp * 1000 <= nowMs) return null;
    if (typeof payload.jti !== "string" || payload.jti.length < 16) return null;
    return payload;
  } catch {
    return null;
  }
}
