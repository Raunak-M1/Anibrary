"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, msg } from "@/lib/client/api";
import { ErrorBox, OkBox, Spinner, primaryBtn } from "@/components/auth/ui";

export function FeedbackForm() {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [st, setSt] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSt(null);
    const r = await api("/api/support", "POST", {
      action: "open",
      category: "feedback",
      subject: subject.trim(),
      body: body.trim(),
    });
    setBusy(false);
    if (r.ok) {
      setSt({ ok: true, text: "Thanks for your feedback! We'll read every word." });
      setSubject("");
      setBody("");
      router.refresh();
    } else {
      setSt({ ok: false, text: msg(r) });
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-1.5">
        <label htmlFor="fb-subject" className="text-sm font-medium">
          Subject <span aria-hidden className="text-muted">*</span>
        </label>
        <input
          id="fb-subject"
          type="text"
          required
          minLength={3}
          maxLength={140}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="What is your feedback about?"
          className="min-h-11 w-full rounded-xl border border-line bg-ink-850 px-4 py-2.5 text-sm placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        />
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="fb-body" className="text-sm font-medium">
          Message <span aria-hidden className="text-muted">*</span>
        </label>
        <textarea
          id="fb-body"
          required
          minLength={1}
          maxLength={5000}
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Tell us more…"
          className="w-full resize-y rounded-xl border border-line bg-ink-850 px-4 py-3 text-sm placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
        />
        <p className="text-right text-xs text-muted">{body.length}/5000</p>
      </div>

      {st && (st.ok ? <OkBox>{st.text}</OkBox> : <ErrorBox>{st.text}</ErrorBox>)}

      <button
        type="submit"
        disabled={busy || subject.trim().length < 3 || body.trim().length === 0}
        className={`${primaryBtn} w-full sm:w-fit`}
      >
        {busy && <Spinner />}
        Send feedback
      </button>
    </form>
  );
}
