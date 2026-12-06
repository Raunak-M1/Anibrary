import { NextResponse } from "next/server";
import { getSocialFlags } from "@/lib/auth/social";
import { createUserClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const PROVIDERS = ["google", "apple"] as const;
type Provider = (typeof PROVIDERS)[number];

/** Starts a social sign-in. A provider that is switched off answers 404, like any disabled feature. */
export async function GET(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  if (!PROVIDERS.includes(provider as Provider)) return new NextResponse("Not found", { status: 404 });

  const flags = await getSocialFlags();
  if (!flags[provider as Provider]) return new NextResponse("Not found", { status: 404 });

  const base = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: provider as Provider,
    options: { redirectTo: `${base}/api/auth/oauth/callback`, skipBrowserRedirect: true },
  });

  // Switched on but not configured in Supabase: say so plainly instead of faking success.
  if (error || !data?.url) {
    return NextResponse.redirect(`${base}/login?error=provider`, { status: 303 });
  }
  return NextResponse.redirect(data.url, { status: 303 });
}
