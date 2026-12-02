import type { Metadata } from "next";
import Link from "next/link";
import { NewTicketForm } from "@/components/community/RequestAndSupportForms";
import { LoginRequired } from "@/components/auth/LoginRequired";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Support", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">Support needs the database to be configured.</div>;
  const me = await getMe().catch(() => null);
  if (!me?.profile) return <LoginRequired feature="support" next="/support" />;
  const { data } = await (await createUserClient()).from("support_tickets").select("id,subject,status,category,updated_at").order("updated_at", { ascending: false }).limit(30);
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Support</h1>
      <p className="mt-1 text-sm text-muted">Check the <Link href="/guides" className="text-lime-400 underline">guides &amp; FAQ</Link> first, or open a ticket below.</p>
      <div className="mt-5 rounded-2xl border border-line bg-ink-850 p-5"><NewTicketForm /></div>
      <h2 className="mt-8 mb-2 font-bold">Your tickets</h2>
      {(data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No tickets yet.</p> : (
        <ul className="grid gap-2">
          {(data ?? []).map((t) => <li key={t.id as string}><Link href={`/support/${t.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm hover:border-lime-400/60"><span className="min-w-0 truncate font-medium">{t.subject as string}</span><span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs capitalize text-muted">{t.status as string}</span></Link></li>)}
        </ul>
      )}
    </div>
  );
}
