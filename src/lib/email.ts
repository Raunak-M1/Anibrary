import "server-only";
import type { Mailer } from "./owner/service.ts";
import { emailConfigured } from "./config";

/** Resend REST mailer. Returns null when not configured so callers can fail closed explicitly. */
export function createMailer(): Mailer | null {
  if (!emailConfigured()) return null;
  return {
    async send(to, subject, text) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Email provider responded ${res.status}`);
    },
  };
}
