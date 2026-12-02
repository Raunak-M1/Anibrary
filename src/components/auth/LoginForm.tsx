"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, msg } from "@/lib/client/api";
import { otpSchema, safeNext } from "@/lib/validation";
import { OtpEntry } from "./OtpEntry";
import { Card, ErrorBox, Field, Spinner, ghostBtn, inputCls, primaryBtn } from "./ui";

const Creds = z.object({
  identifier: z.string().trim().min(3, "Enter your username").max(254),
  password: z.string().min(1, "Enter your password").max(256),
});
const Mfa = z.object({ code: otpSchema });
type CredsT = z.infer<typeof Creds>;
type MfaT = z.infer<typeof Mfa>;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextParam = params.get("next");
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [step, setStep] = useState<"credentials" | "mfa">("credentials");
  const [error, setError] = useState<string | null>(params.get("error") === "link" ? "That sign-in link is invalid or expired." : null);

  const creds = useForm<CredsT>({ resolver: zodResolver(Creds) });
  const mfa = useForm<MfaT>({ resolver: zodResolver(Mfa) });

  const goHome = () => { router.push(safeNext(nextParam, "/")); router.refresh(); };

  async function submitCreds(v: CredsT) {
    setError(null);
    const r = await api<{ next?: string }>("/api/auth/login", "POST", v);
    if (r.ok && r.data.next === "mfa") return setStep("mfa");
    if (r.ok) return goHome();
    setError(msg(r, "Sign-in failed. Please try again."));
  }

  async function submitMfa(v: MfaT) {
    setError(null);
    const r = await api<{ redirect?: string }>("/api/auth/owner/mfa", "POST", v);
    if (r.ok && r.data.redirect) { router.push(r.data.redirect); return router.refresh(); }
    setError(msg(r, "Verification failed."));
    mfa.reset();
    if (r.status === 429 || r.status === 503) setStep("credentials");
  }

  if (step === "mfa") {
    return (
      <Card>
        <form onSubmit={mfa.handleSubmit(submitMfa)} noValidate className="grid gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold"><ShieldCheck className="text-lime-400" aria-hidden /> Verify it’s you</h1>
            <p className="mt-1 text-sm text-muted">Enter the 6-digit code from your authenticator app. This step expires in 5 minutes.</p>
          </div>
          <Field label="Authenticator code" error={mfa.formState.errors.code?.message}>
            <input {...mfa.register("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus className={`${inputCls} text-center text-lg tracking-[0.5em]`} />
          </Field>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button disabled={mfa.formState.isSubmitting} className={primaryBtn}>{mfa.formState.isSubmitting && <Spinner />} Verify</button>
          <button type="button" onClick={() => { setStep("credentials"); setError(null); }} className="text-sm text-muted hover:text-fg">Back</button>
        </form>
      </Card>
    );
  }

  return (
    <Card>
      <h1 className="text-2xl font-extrabold">Sign in</h1>
      <p className="mt-1 mb-4 text-sm text-muted">Browsing doesn’t need an account.</p>

      <div role="tablist" aria-label="Sign-in method" className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-line p-1 text-sm">
        {(["password", "otp"] as const).map((m) => (
          <button key={m} role="tab" aria-selected={mode === m} type="button" onClick={() => { setMode(m); setError(null); }}
            className={`rounded-md py-1.5 font-medium ${mode === m ? "bg-lime-400/15 text-lime-300" : "text-muted hover:text-fg"}`}>
            {m === "password" ? "Password" : "Email code"}
          </button>
        ))}
      </div>

      {mode === "password" ? (
        <form onSubmit={creds.handleSubmit(submitCreds)} noValidate className="grid gap-4">
          <Field label="Username or Owner email" error={creds.formState.errors.identifier?.message}>
            <input {...creds.register("identifier")} autoComplete="username" autoCapitalize="none" spellCheck={false} className={inputCls} />
          </Field>
          <Field label="Password" error={creds.formState.errors.password?.message}>
            <input {...creds.register("password")} type="password" autoComplete="current-password" className={inputCls} />
          </Field>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button disabled={creds.formState.isSubmitting} className={primaryBtn}>{creds.formState.isSubmitting && <Spinner />} Sign in</button>
          <Link href="/forgot-password" className="text-center text-sm text-muted hover:text-fg">Forgot password?</Link>
        </form>
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-muted">We’ll email a 6-digit code to your registered address.</p>
          <OtpEntry purpose="login" onVerified={({ hasProfile }) => { if (hasProfile) goHome(); else { router.push("/signup/profile"); router.refresh(); } }} />
        </div>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-line pt-4 text-sm">
        <span className="text-muted">New here?</span>
        <Link href="/signup" className={ghostBtn}>Create account</Link>
      </div>
    </Card>
  );
}
