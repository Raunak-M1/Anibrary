"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, msg } from "@/lib/client/api";
import { changePasswordSchema, emailSchema, resetPasswordSchema } from "@/lib/validation";
import { Card, ErrorBox, Field, OkBox, Spinner, inputCls, primaryBtn } from "./ui";

export function ForgotPasswordForm({ expired }: { expired: boolean }) {
  const Schema = z.object({ email: emailSchema });
  const form = useForm<z.infer<typeof Schema>>({ resolver: zodResolver(Schema) });
  const [state, setState] = useState<{ kind: "idle" } | { kind: "ok"; text: string } | { kind: "err"; text: string }>({ kind: "idle" });
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">Reset your password</h1>
      <p className="mt-1 mb-4 text-sm text-muted">We’ll email you a link to choose a new one.</p>
      <form noValidate className="grid gap-4" onSubmit={form.handleSubmit(async (v) => {
        const r = await api("/api/auth/password/forgot", "POST", v);
        setState(r.ok ? { kind: "ok", text: msg(r) } : { kind: "err", text: msg(r) });
      })}>
        {expired && <ErrorBox>That reset link has expired or was already used. Request a new one.</ErrorBox>}
        <Field label="Email" error={form.formState.errors.email?.message}><input {...form.register("email")} type="email" autoComplete="email" className={inputCls} /></Field>
        {state.kind === "ok" && <OkBox>{state.text}</OkBox>}
        {state.kind === "err" && <ErrorBox>{state.text}</ErrorBox>}
        <button disabled={form.formState.isSubmitting} className={primaryBtn}>{form.formState.isSubmitting && <Spinner />} Send reset link</button>
      </form>
      <p className="mt-4 text-center text-sm"><Link href="/login" className="text-muted hover:text-fg">Back to sign in</Link></p>
    </Card>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const form = useForm<z.infer<typeof resetPasswordSchema>>({ resolver: zodResolver(resetPasswordSchema) });
  const [error, setError] = useState<string | null>(null);
  const e = form.formState.errors;
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">Choose a new password</h1>
      <form noValidate className="mt-4 grid gap-4" onSubmit={form.handleSubmit(async (v) => {
        setError(null);
        const r = await api("/api/auth/password/update", "POST", v);
        if (r.ok) { router.push("/?reset=1"); return router.refresh(); }
        setError(r.status === 401 ? "This reset session expired. Request a new link." : msg(r));
      })}>
        <Field label="New password" error={e.password?.message}><input {...form.register("password")} type="password" autoComplete="new-password" className={inputCls} /></Field>
        <Field label="Confirm new password" error={e.confirm?.message}><input {...form.register("confirm")} type="password" autoComplete="new-password" className={inputCls} /></Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <button disabled={form.formState.isSubmitting} className={primaryBtn}>{form.formState.isSubmitting && <Spinner />} Update password</button>
      </form>
    </Card>
  );
}

/** Used in Settings → Account. */
export function ChangePasswordForm() {
  const form = useForm<z.infer<typeof changePasswordSchema>>({ resolver: zodResolver(changePasswordSchema) });
  const [state, setState] = useState<{ kind: "idle" } | { kind: "ok" } | { kind: "err"; text: string }>({ kind: "idle" });
  const e = form.formState.errors;
  return (
    <form noValidate className="grid max-w-sm gap-4" onSubmit={form.handleSubmit(async (v) => {
      setState({ kind: "idle" });
      const r = await api("/api/auth/password/change", "POST", v);
      if (r.ok) { setState({ kind: "ok" }); form.reset(); } else setState({ kind: "err", text: msg(r) });
    })}>
      <Field label="Current password" error={e.current?.message}><input {...form.register("current")} type="password" autoComplete="current-password" className={inputCls} /></Field>
      <Field label="New password" error={e.next?.message}><input {...form.register("next")} type="password" autoComplete="new-password" className={inputCls} /></Field>
      <Field label="Confirm new password" error={e.confirm?.message}><input {...form.register("confirm")} type="password" autoComplete="new-password" className={inputCls} /></Field>
      {state.kind === "ok" && <OkBox>Password updated. Other devices were signed out.</OkBox>}
      {state.kind === "err" && <ErrorBox>{state.text}</ErrorBox>}
      <button disabled={form.formState.isSubmitting} className={primaryBtn}>{form.formState.isSubmitting && <Spinner />} Change password</button>
    </form>
  );
}
