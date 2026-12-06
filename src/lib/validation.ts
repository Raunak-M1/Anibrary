/**
 * Shared Zod schemas, used by BOTH client forms and server routes (the server is authoritative).
 * Written to work on zod 3.25+ and zod 4.
 */
import { z } from "zod";

export const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
export const RESERVED_USERNAMES = ["admin", "administrator", "owner", "keyid", "key_id", "anibrary", "support", "moderator", "mod", "staff", "system", "root", "null", "undefined"];

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(254);
export const otpSchema = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code");
export const usernameSchema = z.string().trim().regex(USERNAME_RE, "3–20 characters: letters, numbers or underscore");
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");

export const MIN_AGE = 13;

/** Age in whole years, or null when the date does not exist (e.g. 31 February) or is absurd. */
export function ageFromDob(year: number, month: number, day: number): number | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const beforeBirthday =
    now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  return age < 0 || age > 120 ? null : age;
}

export const profileSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(50),
    dobDay: z.coerce.number().int().min(1).max(31),
    dobMonth: z.coerce.number().int().min(1).max(12),
    dobYear: z.coerce.number().int().min(1900).max(new Date().getFullYear()),
    username: usernameSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords don\u2019t match" })
  .refine((v) => ageFromDob(v.dobYear, v.dobMonth, v.dobDay) !== null, { path: ["dobDay"], message: "Enter a real date of birth" })
  .refine((v) => (ageFromDob(v.dobYear, v.dobMonth, v.dobDay) ?? 0) >= MIN_AGE, { path: ["dobDay"], message: `You must be at least ${MIN_AGE}` });
export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password").max(256), next: passwordSchema, confirm: z.string() })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "Passwords don’t match" })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Choose a different password" });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don’t match" });

/** Status is automatic: there is no manual control. `dropped` rows kept from the old model have no status. */
export const WATCH_STATUSES = ["watching", "watched"] as const;
export const PLAYLIST_LIMIT = 100;
export const PLAYLIST_LIMIT_MESSAGE = "You have reached the maximum of 100 playlists. Delete some playlists to add a new one.";
export const playlistNameSchema = z.string().trim().min(1, "Enter a name").max(60, "Use at most 60 characters");
export const visibilitySchema = z.enum(["public", "members", "private"]);

/** Only same-site relative paths are honoured for post-login redirects (blocks open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !/^\/(?![/\\])/.test(next)) return fallback;
  if (next.startsWith("/admin") || next.startsWith("/api")) return fallback;
  return next.length > 300 ? fallback : next;
}

/** https-only link check for user-submitted URLs. */
export function isHttpsUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !!u.hostname.includes(".") && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** Mirrors the database's generated `anime_requests.title_key` so duplicate requests can be detected before insert. */
export function requestKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "");
}
