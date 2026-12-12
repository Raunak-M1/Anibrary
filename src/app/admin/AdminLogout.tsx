"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

export function AdminLogout() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try { await fetch("/api/auth/logout", { method: "POST" }); } finally { router.push("/login"); router.refresh(); }
      }}
      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-danger/30 px-3 py-2 text-sm text-muted transition hover:border-danger/60 hover:bg-danger/10 hover:text-danger disabled:opacity-50"
    >
      <LogOut size={16} aria-hidden /> {busy ? "Signing out…" : "End KEY ID session"}
    </button>
  );
}
