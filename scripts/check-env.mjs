#!/usr/bin/env node
// Checks your environment against .env.example WITHOUT printing any value.
// Usage: node scripts/check-env.mjs [path-to-env-file]   (default .env.local; real process.env also counts)
import { readFileSync, existsSync } from "node:fs";

const file = process.argv[2] ?? ".env.local";
const parse = (text) => Object.fromEntries(text.split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const example = parse(readFileSync(new URL("../.env.example", import.meta.url), "utf8"));
const mine = { ...(existsSync(file) ? parse(readFileSync(file, "utf8")) : {}) };
for (const k of Object.keys(example)) if (process.env[k]) mine[k] = process.env[k];

const PLACEHOLDER = /^(YOUR_|GENERATE_|owner@example|https:\/\/your-project|security@your-domain|.*example\.com?$)/i;
const REQUIRED = ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "OWNER_EMAIL", "OWNER_PASSWORD_HASH", "OWNER_TOTP_SECRET", "OWNER_SESSION_SECRET", "CRON_SECRET"];
const OPTIONAL = ["RESEND_API_KEY", "EMAIL_FROM", "OWNER_NOTIFICATION_EMAIL"];
let bad = 0;
const line = (s, k, msg) => console.log(`${s} ${k.padEnd(32)} ${msg}`);

for (const k of REQUIRED) {
  const v = mine[k];
  if (!v) { line("✗", k, "missing"); bad++; }
  else if (PLACEHOLDER.test(v)) { line("✗", k, "still the placeholder from .env.example"); bad++; }
  else if (k === "CRON_SECRET" && v.length < 16) { line("✗", k, "too short (need 16+ characters)"); bad++; }
  else if (k === "OWNER_SESSION_SECRET" && v.length < 32) { line("✗", k, "too short (need 32+ characters)"); bad++; }
  else line("✓", k, "set");
}
for (const k of OPTIONAL) { const v = mine[k]; line(v && !PLACEHOLDER.test(v) ? "✓" : "·", k, v && !PLACEHOLDER.test(v) ? "set" : "not set (email features stay off)"); }
if (mine.OWNER_ALLOW_NO_EMAIL === "true") { line("!", "OWNER_ALLOW_NO_EMAIL", "is true: development only, never in production"); bad++; }
if (mine.NEXT_PUBLIC_DEMO_MODE === "true") line("!", "NEXT_PUBLIC_DEMO_MODE", "is true: fine until Supabase is set, then set it to false");
if (mine.NEXT_PUBLIC_SITE_URL && /^http:\/\//.test(mine.NEXT_PUBLIC_SITE_URL) && !/localhost|127\.0\.0\.1/.test(mine.NEXT_PUBLIC_SITE_URL)) { line("✗", "NEXT_PUBLIC_SITE_URL", "uses http:// on a public host"); bad++; }
for (const k of Object.keys(mine)) if (k.startsWith("NEXT_PUBLIC_") && /SERVICE|SECRET|PASSWORD|HASH|TOTP|RESEND/.test(k)) { line("✗", k, "a NEXT_PUBLIC_ variable is sent to every browser. Rename it."); bad++; }
const key = mine.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (key && key.split(".").length === 3) { try { const role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role; if (role === "service_role") { line("✗", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "contains the SERVICE ROLE key! Replace it with the anon/public key now."); bad++; } } catch { /* not a JWT: new-style keys are fine */ } }
console.log(bad ? `\n${bad} problem(s). Fix them, then run again.` : "\nEnvironment looks complete. (This only checks names and shapes, not that the values work.)");
process.exit(bad ? 1 : 0);
