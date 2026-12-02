"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Users } from "lucide-react";
import { parseInvite } from "@/lib/rooms";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, Spinner, inputCls, primaryBtn } from "@/components/auth/ui";

/** "Watch together" on the player page: opens a room on this episode and goes there. */
export function WatchTogetherButton({ episodeId, signedIn }: { episodeId: string; signedIn: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (!signedIn) { router.push(`/login?next=${encodeURIComponent(`/watch/${episodeId}`)}`); return; }
    setBusy(true); setErr(null);
    const r = await api<{ id?: string }>("/api/rooms", "POST", { action: "create", episodeId });
    setBusy(false);
    if (r.ok && r.data.id) router.push(`/rooms/${r.data.id}`); else setErr(msg(r));
  }
  return (<div><button onClick={go} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-lime-400/60 disabled:opacity-60">{busy ? <Spinner /> : <Users size={14} aria-hidden />} Watch together</button>{err && <div className="mt-2"><ErrorBox>{err}</ErrorBox></div>}</div>);
}

/** Paste an invite link or code. */
export function JoinRoomForm() {
  const router = useRouter();
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const code = parseInvite(v);
    if (!code) { setErr("That doesn’t look like an invite link."); return; }
    setBusy(true); setErr(null);
    const r = await api<{ id?: string }>("/api/rooms", "POST", { action: "join", code });
    setBusy(false);
    if (r.ok && r.data.id) router.push(`/rooms/${r.data.id}`); else setErr(r.status === 400 ? "That doesn’t look like an invite link." : msg(r));
  }
  return (
    <form onSubmit={submit} className="grid gap-2">
      <label className="grid gap-1 text-sm">Invite link<input value={v} onChange={(e) => setV(e.target.value)} placeholder="https://…/rooms/join/…" className={inputCls} /></label>
      {err && <ErrorBox>{err}</ErrorBox>}
      <button disabled={busy || v.trim().length < 16} className={`${primaryBtn} w-fit`}>{busy && <Spinner />} Join room</button>
    </form>
  );
}

/** Landing for /rooms/join/<code>: joins once, then redirects. */
export function JoinFromLink({ code }: { code: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    api<{ id?: string }>("/api/rooms", "POST", { action: "join", code }).then((r) => {
      if (off) return;
      if (r.ok && r.data.id) router.replace(`/rooms/${r.data.id}`); else setErr(r.status === 400 ? "That invite link is malformed." : msg(r));
    });
    return () => { off = true; };
  }, [code, router]);
  return err ? <ErrorBox>{err}</ErrorBox> : <p role="status" className="flex items-center gap-2 text-sm text-muted"><Spinner /> Joining the room…</p>;
}
