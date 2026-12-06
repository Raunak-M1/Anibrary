"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { shortCount } from "@/lib/social";

export function FollowButton({ userId, initialFollowing, initialFollowers, signedIn, next }: {
  userId: string; initialFollowing: boolean; initialFollowers: number; signedIn: boolean; next: string;
}) {
  const router = useRouter();
  const [following, setFollowing] = useState(initialFollowing);
  const [followers, setFollowers] = useState(initialFollowers);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (!signedIn) { router.push(`/login?next=${encodeURIComponent(next)}`); return; }
    setBusy(true); setError(null);
    const want = !following;
    const r = await api<{ following: boolean; followers: number }>("/api/social/follow", "POST", { userId, follow: want });
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return; }
    setFollowing(r.data.following);
    setFollowers(r.data.followers);
    router.refresh();
  }

  return (
    <span className="grid gap-1">
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={following}
        className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-bold disabled:opacity-50 ${
          following ? "border border-line text-fg hover:border-danger/60" : "bg-lime-400 text-[#0a0f02] hover:bg-lime-300"}`}>
        {following ? "Following" : "Follow"}
      </button>
      <span className="sr-only" aria-live="polite">{shortCount(followers)} followers</span>
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </span>
  );
}
