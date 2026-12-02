import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RoomClient } from "@/components/rooms/RoomClient";
import { requireFeature } from "@/lib/features";
import { requireProfile } from "@/lib/auth/session";
import { getEpisodePlayback } from "@/lib/player/data";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Watch together", robots: { index: false } };
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  await requireFeature("rooms");
  const { roomId } = await params;
  if (!UUID.test(roomId)) notFound();
  await requireProfile(`/rooms/${roomId}`);
  const sb = await createUserClient();
  // RLS: only the host and members get a row back, so "not found" also means "not yours".
  const { data: st } = await sb.rpc("room_state", { room: roomId });
  const s = (st as { episode_id: string | null }[] | null)?.[0];
  if (!s) notFound();
  if (!s.episode_id) return <div className="mx-auto max-w-md px-4 py-20 text-center text-sm text-muted">This room has no episode yet. <Link href="/rooms" className="text-lime-400 underline">Back to rooms</Link></div>;
  const r = await getEpisodePlayback(s.episode_id);
  if (!r.ok) return <div role="alert" className="mx-auto max-w-md px-4 py-20 text-center text-sm text-muted">The room’s episode couldn’t be loaded. <Link href={`/rooms/${roomId}`} className="text-lime-400 underline">Retry</Link></div>;
  return <RoomClient key={r.data.episode.id} roomId={roomId} data={r.data} />;
}
