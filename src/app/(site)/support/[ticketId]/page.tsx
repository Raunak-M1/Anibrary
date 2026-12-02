import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TicketReplyForm } from "@/components/community/RequestAndSupportForms";
import { requireProfile } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ticket", robots: { index: false } };
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params;
  await requireProfile(`/support/${ticketId}`);
  if (!UUID.test(ticketId)) notFound();
  const sb = await createUserClient();
  const { data: t } = await sb.from("support_tickets").select("id,subject,status,category,created_at").eq("id", ticketId).maybeSingle(); // RLS: own tickets only
  if (!t) notFound();
  const { data: msgs } = await sb.from("support_messages").select("id,body,from_staff,created_at").eq("ticket_id", ticketId).order("created_at");
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link href="/support" className="text-sm text-muted hover:text-fg">← Support</Link>
      <h1 className="mt-2 text-xl font-extrabold">{t.subject as string}</h1>
      <p className="text-xs capitalize text-muted">{t.category as string} · {t.status as string}</p>
      <ul className="mt-5 grid gap-3">
        {(msgs ?? []).map((m) => (
          <li key={m.id as string} className={`rounded-xl border p-4 ${m.from_staff ? "border-lime-400/40 bg-lime-400/5" : "border-line bg-ink-850"}`}>
            <p className="text-xs text-muted">{m.from_staff ? "Support team" : "You"} · {new Date(m.created_at as string).toLocaleString()}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.body as string}</p>
          </li>
        ))}
      </ul>
      <div className="mt-5">{t.status === "closed" ? <p className="text-sm text-muted">This ticket is closed. Open a new one if you still need help.</p> : <TicketReplyForm ticketId={ticketId} />}</div>
    </div>
  );
}
