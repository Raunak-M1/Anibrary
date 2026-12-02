"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, msg } from "@/lib/client/api";
import { Avatar } from "./Avatar";
import { ErrorBox, OkBox, Spinner, ghostBtn } from "@/components/auth/ui";

const SIZE = 256;

/** Center-crops to a square and re-encodes as WebP in the browser: the picture is small and carries no camera metadata (location). */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.85));
  if (!blob) throw new Error("encode failed");
  return blob;
}

export function AvatarForm({ url, name }: { url: string | null; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(url);
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true); setSt(null);
    try {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Use a PNG, JPEG or WebP image.");
      if (file.size > 15 * 1024 * 1024) throw new Error("That image is too large.");
      const blob = await shrink(file);
      const fd = new FormData();
      fd.append("file", new File([blob], "avatar.webp", { type: "image/webp" }));
      const res = await fetch("/api/account/avatar", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { url?: string; message?: string };
      if (!res.ok) throw new Error(data.message ?? "Upload failed. Please try again.");
      setCurrent(data.url ?? null); setSt({ ok: true, text: "Picture updated." }); router.refresh();
    } catch (e) {
      setSt({ ok: false, text: e instanceof Error ? e.message : "Upload failed." });
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function remove() {
    setBusy(true); setSt(null);
    const r = await api("/api/account/avatar", "DELETE");
    setBusy(false);
    if (r.ok) { setCurrent(null); setSt({ ok: true, text: "Picture removed." }); router.refresh(); } else setSt({ ok: false, text: msg(r) });
  }

  return (
    <section className="rounded-2xl border border-line bg-ink-850 p-5">
      <h2 className="font-bold">Profile picture</h2>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Avatar url={current} name={name} size={72} />
        <div className="grid gap-2">
          <input ref={input} id="avatar-file" type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} disabled={busy} />
          <div className="flex flex-wrap gap-2">
            <label htmlFor="avatar-file" className={`${ghostBtn} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>{busy && <Spinner />} {current ? "Change picture" : "Upload picture"}</label>
            {current && <button type="button" onClick={remove} disabled={busy} className={ghostBtn}>Remove</button>}
          </div>
          <p className="text-xs text-muted">PNG, JPEG or WebP. It is cropped to a square and shrunk on your device before upload.</p>
        </div>
      </div>
      {st && <div className="mt-3">{st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>}</div>}
    </section>
  );
}
