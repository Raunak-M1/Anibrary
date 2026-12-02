import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { navFor } from "@/lib/nav";
import { getPublicSettings } from "@/lib/site-settings";
import { supabaseConfigured } from "@/lib/config";
import { getOwner } from "@/lib/owner/runtime";
import { createUserClient, getVerifiedUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { HeaderClient, type Viewer } from "./HeaderClient";

async function resolveViewer(): Promise<Viewer> {
  try {
    if (await getOwner()) return { kind: "owner" };
    if (!supabaseConfigured()) return { kind: "guest" };
    const user = await getVerifiedUser();
    if (!user) return { kind: "guest" };
    const { data } = await createAdminClient().from("profiles").select("username,display_name,avatar_url").eq("id", user.id).maybeSingle();
    if (!data) return { kind: "guest" };
    const { count } = await (await createUserClient()).from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    return { kind: "user", username: data.username as string, displayName: data.display_name as string, avatarUrl: (data.avatar_url as string | null) ?? null, unread: count ?? 0 };
  } catch {
    return { kind: "guest" };
  }
}

export async function Header() {
  const [viewer, s] = await Promise.all([resolveViewer(), getPublicSettings()]);
  const nav = navFor(s.appearance.hiddenNav, s.features);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink-950/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-4 px-4 sm:px-6">
        <Link href="/" aria-label="ANIBRARY home" className="shrink-0"><Logo logoUrl={s.appearance.logoUrl || undefined} name={s.branding.name} /></Link>
        <HeaderClient nav={nav.map((n) => ({ href: n.href, label: n.label }))} viewer={viewer} />
      </div>
    </header>
  );
}
