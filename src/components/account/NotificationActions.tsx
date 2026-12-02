"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";

export function NotificationActions(props: { mode: "read_all" } | { mode: "item"; id: string; unread: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function run(body: Record<string, unknown>) { setBusy(true); await api("/api/notifications", "POST", body); setBusy(false); router.refresh(); }
  const cls = "rounded-lg border border-line px-2.5 py-1 text-xs hover:border-lime-400/60 disabled:opacity-50";
  if (props.mode === "read_all") return <button disabled={busy} onClick={() => run({ action: "read_all" })} className={cls}>Mark all read</button>;
  return (
    <div className="flex shrink-0 gap-1.5">
      {props.unread && <button disabled={busy} onClick={() => run({ action: "read", id: props.id })} className={cls}>Mark read</button>}
      <button disabled={busy} onClick={() => run({ action: "delete", id: props.id })} className={cls} aria-label="Delete notification">Delete</button>
    </div>
  );
}
