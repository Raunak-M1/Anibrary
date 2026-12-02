"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, msg } from "@/lib/client/api";
import { VideoPlayer, type PlayerController } from "@/components/player/VideoPlayer";
import { resolvePlayback } from "@/lib/player/selection";
import { followAction } from "@/lib/rooms";
import type { PlaybackData } from "@/lib/player/data";
import { ErrorBox, Spinner, inputCls, primaryBtn } from "@/components/auth/ui";

interface Person { id: string; username: string; name: string; host: boolean }
interface Msg { id: string; userId: string; body: string; at: string }
interface StateRes {
  me: string; inviteCode?: string; roster: Person[]; messages: Msg[];
  room: { hostId: string; episodeId: string | null; position: number; playing: boolean; closed: boolean; ageMs: number };
}
const POLL_MS = 2000, HEARTBEAT_MS = 5000;

export function RoomClient({ roomId, data }: { roomId: string; data: PlaybackData }) {
  const router = useRouter();
  const ctrl = useRef<PlayerController | null>(null);
  const [st, setSt] = useState<StateRes | null>(null);
  const [lost, setLost] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [explicit, setExplicit] = useState<{ serverId?: string; languageKey?: string }>({});
  const received = useRef(0);
  const since = useRef<string | undefined>(undefined);
  const live = useRef<StateRes | null>(null);
  const hostRef = useRef(false);

  const isHost = !!st && st.me === st.room.hostId;
  hostRef.current = isHost;
  const resolved = resolvePlayback(data.servers, data.sources, data.languages, data.prefs, explicit);

  // ── follow the room (everyone) ──
  const follow = useCallback(async (userGesture = false) => {
    const s = live.current; if (!s || hostRef.current || !ctrl.current) return;
    const cur = ctrl.current.get();
    if (!cur.ready) return;
    const act = userGesture ? { position: followAction({ position: -1e9, playing: !s.room.playing }, s.room, Date.now() - received.current)!.position, playing: s.room.playing } : followAction(cur, s.room, Date.now() - received.current);
    if (!act) return;
    const ok = await ctrl.current.apply(act.position, act.playing);
    setBlocked(!ok);
  }, []);

  useEffect(() => {
    let stop = false;
    async function tick() {
      if (stop || document.hidden) return;
      const r = await api<StateRes>("/api/rooms", "POST", { action: "state", roomId, since: since.current });
      if (stop) return;
      if (r.status === 404 || r.status === 401) { setLost(true); return; }
      if (!r.ok) return; // transient: keep the last state and try again
      const s = r.data as StateRes;
      received.current = Date.now(); live.current = s; setSt(s);
      if (s.messages.length) { since.current = s.messages[s.messages.length - 1]!.at; setMsgs((old) => { const seen = new Set(old.map((m) => m.id)); return [...old, ...s.messages.filter((m) => !seen.has(m.id))].slice(-200); }); }
      if (s.room.episodeId && s.room.episodeId !== data.episode.id) { router.refresh(); return; }
      void follow();
    }
    void tick();
    const t = setInterval(tick, POLL_MS);
    return () => { stop = true; clearInterval(t); };
  }, [roomId, data.episode.id, router, follow]);

  // ── host: report playback ──
  const sync = useCallback(async (playing: boolean, position: number, episodeId?: string) => {
    await api("/api/rooms", "POST", { action: "sync", roomId, playing, position, episodeId });
  }, [roomId]);
  const onControl = useCallback((e: { kind: "play" | "pause" | "seek"; position: number }) => {
    if (!hostRef.current) return;
    const playing = ctrl.current?.get().playing ?? e.kind === "play";
    void sync(e.kind === "pause" ? false : playing || e.kind === "play", e.position);
  }, [sync]);
  useEffect(() => {
    if (!isHost) return;
    const t = setInterval(() => { const c = ctrl.current?.get(); if (c?.playing) void sync(true, c.position); }, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [isHost, sync]);

  async function send(e: FormEvent) {
    e.preventDefault(); if (!text.trim()) return;
    setBusy(true); setErr(null);
    const r = await api("/api/rooms", "POST", { action: "chat", roomId, body: text });
    setBusy(false);
    if (r.ok) setText(""); else setErr(msg(r));
  }
  async function host(action: "close" | "rotate" | "kick" | "leave", userId?: string) {
    if (action === "close" && !window.confirm("Close this room for everyone?")) return;
    const r = await api<{ code?: string }>("/api/rooms", "POST", { action, roomId, userId });
    if (!r.ok) { setErr(msg(r)); return; }
    if (action === "leave") router.push("/rooms");
  }
  const link = st?.inviteCode && typeof window !== "undefined" ? `${window.location.origin}/rooms/join/${st.inviteCode}` : null;
  async function copy() { if (!link) return; try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setErr("Couldn’t copy. Select the link and copy it by hand."); } }

  if (lost) return <div role="alert" className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="text-lg font-bold">You’re no longer in this room</h1><p className="mt-2 text-sm text-muted">It may have been closed, or the host removed you.</p><Link href="/rooms" className="mt-4 inline-block text-lime-400 underline">Back to rooms</Link></div>;
  const nameOf = (id: string) => st?.roster.find((p) => p.id === id)?.name ?? "Member";
  const chip = (on: boolean) => `rounded-lg border px-3 py-1.5 text-sm ${on ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-line bg-ink-850 hover:border-lime-400/50"}`;
  const eps = data.seasons.flatMap((s) => s.episodes.map((e) => ({ ...e, label: `${data.seasons.length > 1 ? `S${s.number} · ` : ""}Ep ${e.number}${e.title ? ` — ${e.title}` : ""}` })));

  return (
    <div className="mx-auto grid max-w-[1500px] gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-3">
        {st?.room.closed && <p role="alert" className="rounded-lg border border-line bg-ink-850 p-3 text-sm">The host closed this room. <Link href="/rooms" className="text-lime-400 underline">Back to rooms</Link></p>}
        {resolved.source && resolved.language ? (
          <VideoPlayer
            key={data.episode.id} source={resolved.source} language={resolved.language} languages={data.languages}
            startAt={0} skips={{ intro: null, outro: null }} speeds={[1]} initialSpeed={1} defaultQuality={data.settings.defaultQuality} show={data.settings.show}
            autoSkipIntro={false} autoSkipOutro={false} autoPlay={false} onEnded={() => { if (hostRef.current) void sync(false, 0); }} onProgress={() => undefined}
            controllerRef={ctrl} onControl={isHost ? onControl : undefined} locked={!isHost}
          />
        ) : <div className="grid aspect-video place-items-center rounded-2xl border border-dashed border-line bg-ink-850 p-6 text-center text-sm text-muted" role="status">No playable source for this episode yet.</div>}
        {!isHost && blocked && <button onClick={() => void follow(true)} className={`${primaryBtn} w-fit`}>Tap to join playback</button>}
        {!isHost && <p className="text-xs text-muted">The host controls play, pause and seeking. Your player follows automatically.</p>}
        <div>
          <h1 className="text-xl font-extrabold">{data.anime.title}</h1>
          <p className="text-sm text-muted">Episode {data.episode.number}{data.episode.title ? ` · ${data.episode.title}` : ""}</p>
        </div>
        {resolved.servers.length > 1 && <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Servers"><span className="text-xs font-bold uppercase tracking-widest text-muted">Server</span>{resolved.servers.map((o) => <button key={o.server.id} aria-pressed={o.server.id === resolved.server?.id} onClick={() => setExplicit({ ...explicit, serverId: o.server.id })} className={chip(o.server.id === resolved.server?.id)}>{o.server.label}</button>)}</div>}
        {resolved.languages.length > 1 && <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Language"><span className="text-xs font-bold uppercase tracking-widest text-muted">Language</span>{resolved.languages.map((l) => <button key={l.key} aria-pressed={l.key === resolved.language?.key} onClick={() => setExplicit({ ...explicit, languageKey: l.key })} className={chip(l.key === resolved.language?.key)}>{l.label}</button>)}</div>}
        <p className="text-xs text-muted">Server and language are yours alone — everyone watches the same moment, in their own audio and subtitles.</p>
      </div>

      <aside className="grid min-w-0 content-start gap-4" aria-label="Room">
        {isHost && (
          <section className="grid gap-2 rounded-2xl border border-line bg-ink-850 p-4">
            <h2 className="font-bold">Host controls</h2>
            <label className="grid gap-1 text-xs text-muted">Episode
              <select value={data.episode.id} onChange={(e) => void sync(false, 0, e.target.value)} className={`${inputCls} text-sm text-fg`}>{eps.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</select></label>
            {link && <><label className="grid gap-1 text-xs text-muted">Invite link (anyone with it can join while the room is open)<input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} text-xs text-fg`} /></label>
              <div className="flex flex-wrap gap-2"><button onClick={copy} className={chip(false)}>{copied ? "Copied" : "Copy link"}</button><button onClick={() => void host("rotate")} className={chip(false)}>New link</button><button onClick={() => void host("close")} className="rounded-lg border border-danger/60 px-3 py-1.5 text-sm text-danger">Close room</button></div></>}
          </section>
        )}
        <section className="rounded-2xl border border-line bg-ink-850 p-4">
          <h2 className="font-bold">In the room ({st?.roster.length ?? 0})</h2>
          <ul className="mt-2 grid gap-1 text-sm">{(st?.roster ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2"><span>{p.name}{p.host && <span className="ml-2 rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">HOST</span>}{p.id === st?.me && <span className="ml-1 text-xs text-muted">(you)</span>}</span>
              {isHost && !p.host && <button onClick={() => void host("kick", p.id)} className="text-xs text-danger hover:underline" aria-label={`Remove ${p.name}`}>Remove</button>}</li>))}</ul>
          {!isHost && <button onClick={() => void host("leave")} className="mt-3 text-xs text-muted underline">Leave room</button>}
        </section>
        <section className="rounded-2xl border border-line bg-ink-850 p-4" aria-labelledby="chat">
          <h2 id="chat" className="font-bold">Chat</h2>
          <ul className="mt-2 grid max-h-80 gap-1.5 overflow-y-auto text-sm" aria-live="polite">
            {msgs.length === 0 && <li className="text-xs text-muted">No messages yet.</li>}
            {msgs.map((m) => <li key={m.id} className="break-words"><span className="font-semibold text-lime-300">{nameOf(m.userId)}</span> <span className="whitespace-pre-wrap">{m.body}</span></li>)}
          </ul>
          <form onSubmit={send} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="rc">Message</label>
            <input id="rc" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} disabled={st?.room.closed} placeholder="Say something…" className={`${inputCls} h-10 min-w-0 flex-1`} />
            <button disabled={busy || !text.trim() || st?.room.closed} className={`${primaryBtn} h-10`}>{busy && <Spinner />} Send</button>
          </form>
          {err && <div className="mt-2"><ErrorBox>{err}</ErrorBox></div>}
        </section>
      </aside>
    </div>
  );
}
