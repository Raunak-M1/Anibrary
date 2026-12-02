import "server-only";
import type { OwnerConfig } from "./owner/service.ts";

const isPlaceholder = (v: string | undefined) => !v || v.startsWith("YOUR_") || v.includes("your-project") || v === "owner@example.com";

export function ownerConfigFromEnv(): OwnerConfig {
  return {
    email: process.env.OWNER_EMAIL ?? "",
    notificationEmail: process.env.OWNER_NOTIFICATION_EMAIL || process.env.OWNER_EMAIL || "",
    passwordHash: process.env.OWNER_PASSWORD_HASH ?? "",
    totpSecret: process.env.OWNER_TOTP_SECRET ?? "",
    sessionSecret: process.env.OWNER_SESSION_SECRET ?? "",
    allowNoEmail: process.env.OWNER_ALLOW_NO_EMAIL === "true" && process.env.NODE_ENV !== "production",
  };
}

export function supabaseConfigured(): boolean {
  return (
    !isPlaceholder(process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    !isPlaceholder(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
    !isPlaceholder(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

export const demoMode = () => process.env.NEXT_PUBLIC_DEMO_MODE === "true";
export const emailConfigured = () => !isPlaceholder(process.env.RESEND_API_KEY) && !!process.env.EMAIL_FROM;
