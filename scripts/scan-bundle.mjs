#!/usr/bin/env node
// After `npm run build`: looks inside the browser bundle (.next/static) for secrets. Prints FILE NAMES and the kind of match, never the secret itself.
// Usage: node scripts/scan-bundle.mjs [dir] [env-file]   (defaults: .next/static  .env.local)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? ".next/static";
const envFile = process.argv[3] ?? ".env.local";
if (!existsSync(dir)) { console.error(`No ${dir}. Run \`npm run build\` first.`); process.exit(2); }

const SERVER_ONLY = ["SUPABASE_SERVICE_ROLE_KEY", "OWNER_PASSWORD_HASH", "OWNER_TOTP_SECRET", "OWNER_SESSION_SECRET", "RESEND_API_KEY", "CRON_SECRET"];
const values = [];
for (const [name, v] of Object.entries({ ...parseEnv(envFile), ...Object.fromEntries(SERVER_ONLY.filter((k) => process.env[k]).map((k) => [k, process.env[k]])) })) {
  if (SERVER_ONLY.includes(name) && v && v.length >= 12) values.push([name, v]);
}
const NAMES = SERVER_ONLY.concat(["service_role"]);
const PATTERNS = [["Resend-style key", /\bre_[A-Za-z0-9_]{20,}\b/], ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g]];

function parseEnv(f) { try { return Object.fromEntries(readFileSync(f, "utf8").split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])); } catch { return {}; } }
function* walk(d) { for (const e of readdirSync(d)) { const p = join(d, e); const s = statSync(p); if (s.isDirectory()) yield* walk(p); else if (/\.(js|mjs|css|html|json|map)$/.test(e)) yield p; } }

let files = 0; const hits = []; const notes = [];
for (const f of walk(dir)) {
  files++;
  const text = readFileSync(f, "utf8");
  for (const [name, v] of values) if (text.includes(v)) hits.push([f, `the VALUE of ${name}`]);
  for (const n of NAMES) if (text.includes(n)) notes.push([f, `the name ${n}`]); // a bare name can appear in library code; only a warning
  for (const [label, re] of PATTERNS) {
    for (const m of text.matchAll(new RegExp(re.source, "g"))) {
      if (label === "JWT") { try { if (JSON.parse(Buffer.from(m[0].split(".")[1], "base64url").toString()).role === "service_role") hits.push([f, "a service_role JWT"]); } catch { /* not decodable */ } }
      else hits.push([f, label]);
    }
  }
}
const noteList = [...new Set(notes.map((h) => h.join("  →  ")))];
const uniq = [...new Set(hits.map((h) => h.join("  →  ")))];
console.log(`Scanned ${files} file(s) in ${dir}.`);
if (uniq.length) { console.log("\nFOUND (do NOT deploy; find which client file imports server code):"); uniq.forEach((u) => console.log("  ✗ " + u)); process.exit(1); }
console.log("✓ No server-only VALUES, service-role JWTs or Resend-style keys found in the browser bundle.");
if (noteList.length) { console.log("\nNote (not a failure): these files contain a secret's NAME. Library code can do that; open the file and make sure no value sits next to it:"); noteList.forEach((u) => console.log("  · " + u)); }
