"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";

export function BannerQueueActions({ userId, username }: { userId: string; username: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(approve: boolean) {
    setBusy(true); setError(null);
    const r = await api("/api/admin/banners", "POST", { userId, approve });
    setBusy(false);
    if (r.ok) router.refresh(); else setError(msg(r));
  }

  return (
    <div className="mt-3 grid gap-2">
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => act(true)}
          className="min-h-11 flex-1 rounded-xl bg-lime-400 text-sm font-bold text-[#0a0f02] disabled:opacity-50">
          Approve
        </button>
        <button type="button" disabled={busy} onClick={() => act(false)}
          className="min-h-11 rounded-xl border border-danger/50 px-4 text-sm text-danger disabled:opacity-50">
          Reject
        </button>
      </div>
      <p className="text-xs text-muted">Approving publishes the banner on @{username}&rsquo;s profile.</p>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
