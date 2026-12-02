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
      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-muted hover:text-fg disabled:opacity-50"
    >
      <LogOut size={16} aria-hidden /> {busy ? "Signing out…" : "End KEY ID session"}
    </button>
  );
}
