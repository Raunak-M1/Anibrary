import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { OwnerStore } from "./service.ts";

/** Supabase (service role) implementation of OwnerStore. Used for DATA only — never for Owner authentication. */
export function createOwnerStore(): OwnerStore {
  const db = () => createAdminClient();
  /** Unwraps one row. Typed loosely on purpose: the untyped client cannot infer column types. */
  const ok = (r: { data: unknown; error: { message: string } | null }): Record<string, unknown> | null => {
    if (r.error) throw new Error(r.error.message);
    return (r.data as Record<string, unknown> | null) ?? null;
  };

  return {
    async getOwnerByEmail(email) {
      const row = ok(await db().from("owner_accounts").select("id,email,last_totp_counter,role").eq("email", email).eq("role", "owner").maybeSingle());
      return row ? { id: row.id as string, email: row.email as string, lastTotpCounter: Number(row.last_totp_counter) } : null;
    },
    async countFailures(sinceMs, ipHash) {
      const since = new Date(sinceMs).toISOString();
      const base = () => db().from("login_events").select("id", { count: "exact", head: true })
        .eq("subject_type", "owner").eq("success", false).neq("reason", "alert_sent").gte("created_at", since);
      const [ip, all] = await Promise.all([base().eq("ip_hash", ipHash), base()]);
      if (ip.error || all.error) throw new Error("rate-limit lookup failed"); // fail closed
      return { ip: ip.count ?? 0, global: all.count ?? 0 };
    },
    async recordEvent(e) {
      const { error } = await db().from("login_events").insert({
        subject_type: "owner", subject_id: e.subjectId, identifier_hash: e.identifierHash,
        success: e.success, reason: e.reason, ip_hash: e.ipHash, user_agent: e.userAgent,
      });
      if (error) throw new Error(error.message);
    },
    async advanceTotpCounter(ownerId, counter) {
      const { data, error } = await db().from("owner_accounts").update({ last_totp_counter: counter })
        .eq("id", ownerId).lt("last_totp_counter", counter).select("id");
      if (error) throw new Error(error.message);
      return (data?.length ?? 0) === 1;
    },
    async createSession(s) {
      const { error } = await db().from("owner_sessions").insert({
        jti: s.jti, owner_id: s.ownerId, expires_at: s.expiresAt.toISOString(), ip_hash: s.ipHash, user_agent: s.userAgent,
      });
      if (error) throw new Error(error.message);
    },
    async getSession(jti) {
      const row = ok(await db().from("owner_sessions").select("owner_id,expires_at,revoked_at").eq("jti", jti).maybeSingle());
      return row ? { ownerId: row.owner_id as string, expiresAt: new Date(row.expires_at as string), revokedAt: row.revoked_at ? new Date(row.revoked_at as string) : null } : null;
    },
    async revokeSession(jti) {
      const { error } = await db().from("owner_sessions").update({ revoked_at: new Date().toISOString() }).eq("jti", jti);
      if (error) throw new Error(error.message);
    },
    async failureAlertSentSince(sinceMs) {
      const { count, error } = await db().from("login_events").select("id", { count: "exact", head: true })
        .eq("subject_type", "owner").eq("reason", "alert_sent").gte("created_at", new Date(sinceMs).toISOString());
      if (error) throw new Error(error.message);
      return (count ?? 0) > 0;
    },
    async audit(e) {
      // Audit failures must not mask the auth outcome, but must not be silent either.
      const { error } = await db().from("admin_audit_logs").insert({
        actor: `owner:${e.ownerId ?? "unknown"}`, action: e.action, result: e.result, detail: e.detail ?? {},
      });
      if (error) console.error("[audit] write failed:", error.message);
    },
  };
}
