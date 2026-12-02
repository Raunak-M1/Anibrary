"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, Spinner, ghostBtn } from "@/components/auth/ui";

export function SignOutEverywhere() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    const r = await api("/api/auth/sessions", "POST", {});
    setBusy(false);
    if (!r.ok) { setErr(msg(r)); return; }
    router.push("/login"); router.refresh();
  }
  return (
    <div className="grid gap-2">
      <button onClick={go} disabled={busy} className={`${ghostBtn} w-fit`}>{busy && <Spinner />} Sign out of all devices</button>
      {err && <ErrorBox>{err}</ErrorBox>}
    </div>
  );
}
