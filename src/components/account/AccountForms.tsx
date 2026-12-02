"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, msg } from "@/lib/client/api";
import { usernameSchema } from "@/lib/validation";
import { ErrorBox, Field, OkBox, Spinner, ghostBtn, inputCls, primaryBtn } from "@/components/auth/ui";

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-ink-850 p-5 ${className}`}>{children}</section>;
}

type Status = { kind: "idle" } | { kind: "ok"; text: string } | { kind: "err"; text: string; suggestions?: string[] };

export function ProfileForm({ displayName, bio }: { displayName: string; bio: string }) {
  const router = useRouter();
  const Schema = z.object({ displayName: z.string().trim().min(1, "Enter a name").max(50), bio: z.string().trim().max(500, "Keep it under 500 characters") });
  const form = useForm<z.infer<typeof Schema>>({ resolver: zodResolver(Schema), defaultValues: { displayName, bio } });
  const [st, setSt] = useState<Status>({ kind: "idle" });
  return (
    <Card>
      <h2 className="font-bold">Profile</h2>
      <form noValidate className="mt-3 grid gap-4" onSubmit={form.handleSubmit(async (v) => {
        const r = await api("/api/account/profile", "PATCH", v);
        setSt(r.ok ? { kind: "ok", text: "Saved." } : { kind: "err", text: msg(r) });
        if (r.ok) router.refresh();
      })}>
        <Field label="Display name" error={form.formState.errors.displayName?.message}><input {...form.register("displayName")} className={inputCls} maxLength={50} /></Field>
        <Field label="Bio" error={form.formState.errors.bio?.message} hint="Plain text, up to 500 characters."><textarea {...form.register("bio")} rows={3} maxLength={500} className={`${inputCls} h-auto py-2`} /></Field>
        {st.kind === "ok" && <OkBox>{st.text}</OkBox>}
        {st.kind === "err" && <ErrorBox>{st.text}</ErrorBox>}
        <button disabled={form.formState.isSubmitting} className={primaryBtn}>{form.formState.isSubmitting && <Spinner />} Save profile</button>
      </form>
    </Card>
  );
}

export function UsernameForm({ username }: { username: string }) {
  const router = useRouter();
  const Schema = z.object({ username: usernameSchema });
  const form = useForm<z.infer<typeof Schema>>({ resolver: zodResolver(Schema), defaultValues: { username } });
  const [st, setSt] = useState<Status>({ kind: "idle" });
  const [live, setLive] = useState<{ state: "idle" | "checking" | "ok" | "taken" | "invalid"; text?: string }>({ state: "idle" });
  const typed = form.watch("username");
  // Live availability hint (advisory only: the database unique index decides on save). Debounced and cancellable.
  useEffect(() => {
    const u = (typed ?? "").trim();
    if (u === username || u === "") { setLive({ state: "idle" }); return; }
    if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) { setLive({ state: "invalid", text: "3–20 characters: letters, numbers or underscore." }); return; }
    const ctl = new AbortController();
    setLive({ state: "checking" });
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/username/check?u=${encodeURIComponent(u)}`, { signal: ctl.signal });
        const d = (await res.json()) as { available?: boolean; message?: string };
        if (res.ok) setLive(d.available ? { state: "ok", text: "Available" } : { state: "taken", text: d.message ?? "Not available" });
        else setLive({ state: "idle" });
      } catch (e) { if ((e as Error).name !== "AbortError") setLive({ state: "idle" }); }
    }, 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [typed, username]);
  async function save(v: z.infer<typeof Schema>) {
    const r = await api<{ suggestions?: string[] }>("/api/account/profile", "PATCH", { username: v.username });
    if (r.ok) { setSt({ kind: "ok", text: "Username updated." }); router.refresh(); }
    else setSt({ kind: "err", text: msg(r), suggestions: r.data.suggestions });
  }
  return (
    <Card>
      <h2 className="font-bold">Username</h2>
      <p className="mt-1 text-sm text-muted">Your public handle. Profile links using the old name stop working when you change it.</p>
      <form noValidate className="mt-3 grid gap-3" onSubmit={form.handleSubmit(save)}>
        <Field label="Username" error={form.formState.errors.username?.message}
          hint={live.state !== "idle" && <span role="status" className={`text-xs ${live.state === "ok" ? "text-lime-300" : live.state === "checking" ? "text-muted" : "text-danger"}`}>{live.state === "checking" ? "Checking…" : live.text}</span>}>
          <input {...form.register("username")} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputCls} />
        </Field>
        {st.kind === "ok" && <OkBox>{st.text}</OkBox>}
        {st.kind === "err" && (
          <ErrorBox>
            {st.text}
            {st.suggestions && st.suggestions.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-2">{st.suggestions.map((s) => <button type="button" key={s} className={ghostBtn} onClick={() => { form.setValue("username", s); setSt({ kind: "idle" }); }}>{s}</button>)}</span>
            )}
          </ErrorBox>
        )}
        <button disabled={form.formState.isSubmitting} className={primaryBtn}>{form.formState.isSubmitting && <Spinner />} Change username</button>
      </form>
    </Card>
  );
}

export function DeleteAccountForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    setBusy(true); setError(null);
    const r = await api("/api/account", "DELETE", { password, confirm });
    setBusy(false);
    if (!r.ok) { setError(msg(r)); return; }
    router.push("/"); router.refresh();
  }
  return (
    <Card className="border-danger/40">
      <h2 className="font-bold text-danger">Delete account</h2>
      <p className="mt-1 text-sm text-muted">Permanently removes your profile, library, progress and preferences. This cannot be undone.</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={`${ghostBtn} mt-3 border-danger/50 text-danger`}>Delete my account…</button>
      ) : (
        <div className="mt-3 grid gap-3">
          <Field label="Current password"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} /></Field>
          <Field label="Type DELETE to confirm"><input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" className={inputCls} /></Field>
          {error && <ErrorBox>{error}</ErrorBox>}
          <div className="flex gap-2">
            <button type="button" disabled={busy || !password || confirm !== "DELETE"} onClick={submit} className="inline-flex h-11 items-center gap-2 rounded-lg bg-danger px-5 font-semibold text-white disabled:opacity-50">{busy && <Spinner />} Permanently delete</button>
            <button type="button" onClick={() => { setOpen(false); setError(null); }} className={ghostBtn}>Cancel</button>
          </div>
        </div>
      )}
    </Card>
  );
}
