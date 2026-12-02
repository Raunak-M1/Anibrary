import { NextResponse } from "next/server";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/validation";

export const runtime = "nodejs";

/** Landing route for Supabase email links (password reset). Exchanges the one-time code for a session. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"), "/");
  // `/reset-password` is allowed through safeNext (only /admin and /api are blocked).
  if (!code || !supabaseConfigured()) return NextResponse.redirect(new URL("/login?error=link", url.origin));
  const sb = await createUserClient();
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/forgot-password?error=expired", url.origin));
  return NextResponse.redirect(new URL(next, url.origin));
}
