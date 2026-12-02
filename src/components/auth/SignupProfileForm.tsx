"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { api, msg } from "@/lib/client/api";
import { USERNAME_RE, profileSchema, type ProfileInput } from "@/lib/validation";
import { Card, ErrorBox, Field, Spinner, inputCls, primaryBtn } from "./ui";

type Avail = { state: "idle" } | { state: "checking" } | { state: "invalid"; message: string } | { state: "available" } | { state: "taken"; suggestions: string[] };

export function SignupProfileForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const form = useForm<z.input<typeof profileSchema>, unknown, ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues: { name: defaultName }, mode: "onBlur" });
  const [avail, setAvail] = useState<Avail>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const username = form.watch("username") ?? "";

  // Debounced, cancellable availability check. Advisory only — the server re-checks and the DB index decides.
  useEffect(() => {
    const u = username.trim();
    if (!u) { setAvail({ state: "idle" }); return; }
    if (!USERNAME_RE.test(u)) { setAvail({ state: "invalid", message: "3–20 characters: letters, numbers or underscore." }); return; }
    setAvail({ state: "checking" });
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/username/check?u=${encodeURIComponent(u)}`, { signal: ctrl.signal });
        const d = (await res.json()) as { available?: boolean; suggestions?: string[]; message?: string };
        if (!res.ok) return setAvail({ state: "idle" });
        setAvail(d.available ? { state: "available" } : d.suggestions ? { state: "taken", suggestions: d.suggestions } : { state: "invalid", message: d.message ?? "Not available." });
      } catch { /* aborted or offline: leave the server check to decide on submit */ if (!ctrl.signal.aborted) setAvail({ state: "idle" }); }
    }, 400);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [username]);

  async function submit(v: ProfileInput) {
    setError(null);
    if (avail.state === "taken") { setError("Choose an available username first."); return; }
    const r = await api<{ redirect?: string; suggestions?: string[] }>("/api/auth/signup/profile", "POST", v);
    if (r.ok) { router.push(r.data.redirect ?? "/"); return router.refresh(); }
    if (r.status === 409 && r.data.suggestions) { setAvail({ state: "taken", suggestions: r.data.suggestions }); setError(msg(r)); return; }
    if (r.status === 401) { setError("Your verification expired. Please start again."); return; }
    setError(msg(r));
  }

  const e = form.formState.errors;
  return (
    <Card className="max-w-md">
      <h1 className="text-2xl font-extrabold">Create your profile</h1>
      <p className="mt-1 mb-4 text-sm text-muted">Step 2 of 2 — email verified. You can edit anything that was pre-filled.</p>
      <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4">
        <Field label="Name" error={e.name?.message}><input {...form.register("name")} autoComplete="name" className={inputCls} /></Field>
        <Field label="Age" error={e.age?.message}><input {...form.register("age")} type="number" inputMode="numeric" min={13} max={120} className={inputCls} /></Field>
        <Field label="Username" error={e.username?.message}
          hint={
            <span className="text-xs" aria-live="polite">
              {avail.state === "checking" && <span className="text-muted">Checking…</span>}
              {avail.state === "available" && <span className="text-lime-300">✓ Available</span>}
              {avail.state === "invalid" && <span className="text-danger">{avail.message}</span>}
              {avail.state === "taken" && (
                <span className="grid gap-1">
                  <span className="text-danger">That username is taken. Try one of these:</span>
                  <span className="flex flex-wrap gap-1.5">
                    {avail.suggestions.map((s) => (
                      <button key={s} type="button" onClick={() => form.setValue("username", s, { shouldValidate: true, shouldDirty: true })} className="rounded-full border border-line px-2.5 py-0.5 text-fg hover:border-lime-400/60">{s}</button>
                    ))}
                  </span>
                </span>
              )}
            </span>
          }>
          <input {...form.register("username")} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} className={inputCls} />
        </Field>
        <Field label="Password" error={e.password?.message}><input {...form.register("password")} type="password" autoComplete="new-password" className={inputCls} /></Field>
        <Field label="Confirm password" error={e.confirmPassword?.message}><input {...form.register("confirmPassword")} type="password" autoComplete="new-password" className={inputCls} /></Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <button disabled={form.formState.isSubmitting || avail.state === "checking"} className={primaryBtn}>{form.formState.isSubmitting && <Spinner />} Create account</button>
      </form>
    </Card>
  );
}
