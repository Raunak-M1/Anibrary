import type { Metadata } from "next";
import Link from "next/link";
import { JoinRoomForm } from "@/components/rooms/RoomButtons";
import { requireFeature } from "@/lib/features";
import { requireProfile } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch together", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  await requireFeature("rooms");
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">Watch together needs the database to be configured.</div>;
  await requireProfile("/rooms");
  const sb = await createUserClient();
  const { data } = await sb.from("watch_rooms").select("id,host_id,created_at,episodes(number,seasons(anime(title)))").is("closed_at", null).order("created_at", { ascending: false }).limit(20);
  const rooms = (data ?? []) as unknown as { id: string; created_at: string; episodes: { number: number | string; seasons: { anime: { title: string } | null } | null } | null }[];
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Watch together</h1>
      <p className="mt-2 text-sm text-muted">Open any episode and press <strong>Watch together</strong> to start a room, then share the invite link. The host controls play, pause and seeking; everyone else follows. Rooms hold up to 20 people.</p>
      <section className="mt-6" aria-labelledby="mine"><h2 id="mine" className="mb-2 font-bold">Your open rooms</h2>
        {rooms.length === 0 ? <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">You’re not in any room right now.</p> : (
          <ul className="grid gap-2">{rooms.map((r) => <li key={r.id}><Link href={`/rooms/${r.id}`} className="block rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm hover:border-lime-400/60"><span className="font-medium">{r.episodes?.seasons?.anime?.title ?? "Room"}{r.episodes ? ` · episode ${Number(r.episodes.number)}` : ""}</span><span className="block text-xs text-muted">Opened {new Date(r.created_at).toLocaleString()}</span></Link></li>)}</ul>)}
      </section>
      <section className="mt-8" aria-labelledby="join"><h2 id="join" className="mb-2 font-bold">Have an invite?</h2><JoinRoomForm /></section>
    </div>
  );
}
