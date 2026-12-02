// Usage: npm run owner:bootstrap
// One-time creation of the Owner row. Reads .env.local; uses the service-role key locally only.
// Refuses to run if an Owner already exists. There is deliberately no HTTP endpoint for this.
import { createClient } from "@supabase/supabase-js";
import { base32Decode } from "../src/lib/owner/totp.ts";

try { process.loadEnvFile(".env.local"); } catch { /* fall back to the real environment (CI/deploy shell) */ }

const need = (k) => {
  const v = process.env[k];
  if (!v || v.startsWith("YOUR_") || v.includes("your-project") || v === "owner@example.com") {
    console.error(`Missing or placeholder value for ${k}. Fill in .env.local first.`);
    process.exit(1);
  }
  return v;
};

const email = need("OWNER_EMAIL");
need("OWNER_NOTIFICATION_EMAIL");
const hash = need("OWNER_PASSWORD_HASH");
const totp = need("OWNER_TOTP_SECRET");
const session = need("OWNER_SESSION_SECRET");
if (!hash.startsWith("scrypt$")) { console.error("OWNER_PASSWORD_HASH must come from `npm run owner:hash`."); process.exit(1); }
if (session.length < 32) { console.error("OWNER_SESSION_SECRET must be at least 32 characters."); process.exit(1); }
try { if (base32Decode(totp).length < 10) throw new Error(); } catch { console.error("OWNER_TOTP_SECRET is not a valid base32 secret."); process.exit(1); }

const db = createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

const { count, error: countErr } = await db.from("owner_accounts").select("id", { count: "exact", head: true });
if (countErr) { console.error("Could not read owner_accounts. Have the migrations been applied?\n", countErr.message); process.exit(1); }
if ((count ?? 0) > 0) { console.error("An Owner already exists. Refusing to create another."); process.exit(1); }

const { error } = await db.from("owner_accounts").insert({ email });
if (error) { console.error("Insert failed:", error.message); process.exit(1); }
await db.from("admin_audit_logs").insert({ actor: "bootstrap", action: "owner.bootstrap", result: "success", detail: {} });
console.log(`Owner account created for ${email}.\nSign in at /login, then enter your authenticator code.`);
