import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffReplyForm, StatusSelect } from "@/components/admin/AdminActions";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireOwnerPage();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const { data: t } = await db.from("support_tickets").select("id,subject,category,status,profiles(username)").eq("id", id).maybeSingle();
  if (!t) notFound();
  const { data: msgs } = await db.from("support_messages").select("id,body,from_staff,created_at").eq("ticket_id", id).order("created_at");
  const who = (t.profiles as unknown as { username: string } | null)?.username;
  return (
    <div className="grid max-w-2xl gap-4">
      <Link href="/admin/support" className="text-sm text-muted hover:text-fg">← Tickets</Link>
      <h1 className="text-xl font-extrabold">{t.subject as string}</h1>
      <p className="flex items-center gap-3 text-xs text-muted">{who ? `@${who}` : "deleted user"} · {t.category as string}<StatusSelect action="ticket.status" idKey="ticketId" id={id} current={t.status as string} options={["open", "pending", "resolved", "closed"]} /></p>
      <ul className="grid gap-3">{(msgs ?? []).map((m) => (
        <li key={m.id as string} className={`rounded-xl border p-4 ${m.from_staff ? "border-lime-400/40 bg-lime-400/5" : "border-line bg-ink-850"}`}>
          <p className="text-xs text-muted">{m.from_staff ? "Staff" : "User"} · {new Date(m.created_at as string).toLocaleString()}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.body as string}</p></li>))}</ul>
      <StaffReplyForm ticketId={id} />
    </div>
  );
}
