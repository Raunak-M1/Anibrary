import type { Metadata } from "next";
import { JoinFromLink } from "@/components/rooms/RoomButtons";
import { requireFeature } from "@/lib/features";
import { requireProfile } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Join a room", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  await requireFeature("rooms");
  const { code } = await params;
  const safe = /^[A-Za-z0-9_-]{16,80}$/.test(code) ? code : null;
  await requireProfile(`/rooms/join/${safe ?? ""}`); // sign in first; the link brings you back here
  return (
    <div className="mx-auto max-w-md px-4 py-20">
      <h1 className="mb-4 text-xl font-extrabold">Watch together</h1>
      {safe ? <JoinFromLink code={safe} /> : <p role="alert" className="text-sm text-danger">That invite link is malformed.</p>}
    </div>
  );
}
