// Usage: npm run owner:hash
// Prompts for the Owner password (no echo), prints ONLY its scrypt hash for OWNER_PASSWORD_HASH.
// The password itself is never written anywhere. Requires Node >= 22.18 (runs the .ts source directly).
import { hashPassword } from "../src/lib/owner/password.ts";

function prompt(label) {
  return new Promise((resolve) => {
    process.stdout.write(label);
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      let data = "";
      stdin.on("data", (c) => (data += c));
      stdin.on("end", () => resolve(data.replace(/\r?\n$/, "")));
      return;
    }
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch) => {
      for (const c of ch) {
        if (c === "\u0003") process.exit(130); // Ctrl-C
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value);
        }
        if (c === "\u007f") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

const a = await prompt("Owner password (min 12 chars): ");
const b = process.stdin.isTTY ? await prompt("Confirm password: ") : a;
if (a !== b) {
  console.error("Passwords do not match.");
  process.exit(1);
}
try {
  const hash = await hashPassword(a);
  console.log("\nOWNER_PASSWORD_HASH=" + hash);
  console.log("\nStore this in .env.local / your deployment secrets. Do not commit it.");
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
