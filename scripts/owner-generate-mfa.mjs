// Usage: OWNER_EMAIL=you@example.com npm run owner:mfa
// Prints a fresh TOTP secret and its otpauth:// URI. Add it to an authenticator app, then store the
// secret in OWNER_TOTP_SECRET. Requires Node >= 22.18.
import { generateTotpSecret, otpauthUri } from "../src/lib/owner/totp.ts";

const account = process.env.OWNER_EMAIL || "owner";
const secret = generateTotpSecret();
console.log("OWNER_TOTP_SECRET=" + secret);
console.log("\nAuthenticator setup URI (paste into a QR generator you trust, or enter the secret manually):");
console.log(otpauthUri(secret, account));
console.log("\nVerify the 6-digit code your app shows works BEFORE deploying; there is no backdoor to recover MFA.");
