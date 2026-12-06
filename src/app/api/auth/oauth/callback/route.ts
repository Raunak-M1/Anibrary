import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Finishes a social sign-in: exchanges the code for a session, then sends half-finished users to the profile step. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? url.origin;
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${base}/login?error=provider`, { status: 303 });

  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data?.user) return NextResponse.redirect(`${base}/login?error=provider`, { status: 303 });

  const { data: profile } = await createAdminClient()
    .from("profiles").select("id").eq("id", data.user.id).maybeSingle();

  return NextResponse.redirect(profile ? `${base}/` : `${base}/signup/profile`, { status: 303 });
}
