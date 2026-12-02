import { timingSafeEqual } from "node:crypto";

/** True only when the request carries `Authorization: Bearer <secret>` and the secret is configured (min 16 chars, not the placeholder). Constant-time comparison. */
export function isAuthorizedCron(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || /^GENERATE_/i.test(secret) || !header) return false; // the .env.example placeholder never works
  const m = /^Bearer (.+)$/.exec(header);
  if (!m) return false;
  const a = Buffer.from(m[1]!);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
