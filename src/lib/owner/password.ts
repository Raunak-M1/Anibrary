import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

// Format: scrypt$N$r$p$<salt b64>$<hash b64>
const N = 2 ** 15;
const R = 8;
const P = 1;
const KEYLEN = 64;
const MAXMEM = 128 * N * R * 2;

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password.normalize("NFKC"), salt, keylen, { N: n, r, p, maxmem: Math.max(MAXMEM, 128 * n * r * 2) }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < 12) throw new Error("Owner password must be at least 12 characters.");
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, N, R, P, KEYLEN);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

/**
 * Constant-time verification. Always performs a scrypt computation, even for a missing or
 * malformed hash, so response time does not reveal whether the owner is configured.
 */
export async function verifyPassword(password: string, stored: string | undefined): Promise<boolean> {
  const parts = (stored ?? "").split("$");
  const valid = parts.length === 6 && parts[0] === "scrypt";
  const n = valid ? Number(parts[1]) : N;
  const r = valid ? Number(parts[2]) : R;
  const p = valid ? Number(parts[3]) : P;
  const salt = valid ? Buffer.from(parts[4]!, "base64") : Buffer.alloc(16);
  const expected = valid ? Buffer.from(parts[5]!, "base64") : Buffer.alloc(KEYLEN);

  // Refuse absurd cost parameters from a tampered env value.
  const sane = Number.isInteger(n) && n >= 2 ** 14 && n <= 2 ** 20 && r >= 1 && r <= 16 && p >= 1 && p <= 4;
  const actual = await scrypt(password, salt, sane ? n : N, sane ? r : R, sane ? p : P, expected.length || KEYLEN);
  const same = actual.length === expected.length && timingSafeEqual(actual, expected);
  return valid && sane && same;
}
