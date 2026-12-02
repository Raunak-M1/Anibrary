import { requireFeature } from "@/lib/features";
import type { Metadata } from "next";
import Link from "next/link";
import { RequestForm } from "@/components/community/RequestAndSupportForms";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Request an anime" };
export const dynamic = "force-dynamic";

export default async function RequestsPage() {
  await requireFeature("requests");
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">Requests need the database to be configured.</div>;
  const me = await getMe().catch(() => null);
  const { data } = await (await createUserClient()).from("anime_requests").select("id,title,status,created_at").order("created_at", { ascending: false }).limit(30);
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Request an anime</h1>
      <p className="mt-1 text-sm text-muted">Tell us what you’d like to see. Titles can only be added if the site has the rights to stream them. Requests are public; duplicates are blocked automatically.</p>
      <div className="mt-5 rounded-2xl border border-line bg-ink-850 p-5">
        {me?.profile ? <RequestForm /> : <p className="text-sm text-muted"><Link href="/login?next=/requests" className="text-lime-400 underline">Sign in</Link> to send a request.</p>}
      </div>
      <h2 className="mt-8 mb-2 font-bold">Recent requests</h2>
      {(data ?? []).length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No requests yet.</p> : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-ink-850">
          {(data ?? []).map((r) => <li key={r.id as string} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><span className="min-w-0 truncate">{r.title as string}</span><span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs capitalize text-muted">{r.status as string}</span></li>)}
        </ul>
      )}
    </div>
  );
}
