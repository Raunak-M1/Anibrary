"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { api, msg } from "@/lib/client/api";

export function ReminderButton({ scheduleId, on, signedIn }: { scheduleId: string; on: boolean; signedIn: boolean }) {
  const router = useRouter();
  const [state, setState] = useState(on);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!signedIn) return <a href="/login?next=/schedule" className="text-xs text-muted hover:text-lime-400">Sign in for reminders</a>;
  async function toggle() {
    setBusy(true); setNote(null);
    const r = await api("/api/reminders", "POST", { scheduleId, on: !state });
    setBusy(false);
    if (r.ok) { setState(!state); router.refresh(); } else setNote(msg(r));
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button onClick={toggle} disabled={busy} aria-pressed={state} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs disabled:opacity-50 ${state ? "border-lime-400 text-lime-400" : "border-line text-muted hover:text-fg"}`}>
        {state ? <BellRing size={14} aria-hidden /> : <Bell size={14} aria-hidden />} {state ? "Reminder on" : "Remind me"}
      </button>
      {note && <span role="alert" className="text-xs text-danger">{note}</span>}
    </span>
  );
}
