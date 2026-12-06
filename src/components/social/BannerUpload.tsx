"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";

/** Own profile: upload a 16:9 banner. It waits in a private queue until the site owner approves it. */
export function BannerUpload({ hasBanner }: { hasBanner: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true); setError(null); setNote(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/account/banner", { method: "POST", body: form });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    setBusy(false);
    if (!res.ok) { setError(data.message ?? "Couldn\u2019t upload that image."); return; }
    setNote("Your banner is waiting for the site owner\u2019s approval. It is not visible to anyone yet.");
    router.refresh();
  }

  async function remove() {
    setBusy(true); setError(null); setNote(null);
    const res = await fetch("/api/account/banner", { method: "DELETE" });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    setBusy(false);
    if (!res.ok) { setError(data.message ?? "Couldn\u2019t remove your banner."); return; }
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm hover:border-lime-400/60 disabled:opacity-50">
          <ImagePlus size={16} aria-hidden /> {hasBanner ? "Change banner" : "Add banner"}
        </button>
        {hasBanner && (
          <button type="button" disabled={busy} onClick={remove}
            className="min-h-11 rounded-xl border border-line px-4 text-sm text-muted hover:border-danger/60 hover:text-danger disabled:opacity-50">
            Remove
          </button>
        )}
      </div>
      <p className="text-xs text-muted">Wide 16:9 image, PNG, JPEG or WebP, up to 2 MB. Reviewed before it goes live.</p>
      {note && <p role="status" className="text-xs text-lime-300">{note}</p>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
