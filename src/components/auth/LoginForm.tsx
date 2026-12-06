"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, msg } from "@/lib/client/api";
import { otpSchema, safeNext } from "@/lib/validation";
import { OtpEntry } from "./OtpEntry";
import { Card, ErrorBox, Field, Spinner, inputCls, primaryBtn } from "./ui";

const Creds = z.object({
  identifier: z.string().trim().min(3, "Enter your username or email").max(254),
  password: z.string().min(1, "Enter your password").max(256),
});
const Mfa = z.object({ code: otpSchema });
type CredsT = z.infer<typeof Creds>;
type MfaT = z.infer<typeof Mfa>;

/** Social buttons appear only when the matching switch is on in the admin panel. */
export function LoginForm({ google = false, apple = false }: { google?: boolean; apple?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const nextParam = params.get("next");
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [step, setStep] = useState<"credentials" | "mfa">("credentials");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    const e = params.get("error");
    if (e === "link") return "That sign-in link is invalid or expired.";
    if (e === "provider") return "That sign-in method isn\u2019t available right now. Use your password or an email code.";
    return null;
  });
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
            <h1 className="flex items-center gap-2 text-2xl font-extrabold">
              <ShieldCheck className="text-lime-400" aria-hidden /> Verify it&rsquo;s you
            </h1>
            <p className="mt-1 text-sm text-muted">Enter the 6-digit code from your authenticator app. This step expires in 5 minutes.</p>
          </div>
          <Field label="Authenticator code" error={mfa.formState.errors.code?.message}>
            <input {...mfa.register("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus className={`${inputCls} text-center text-lg tracking-[0.5em]`} />
          </Field>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button disabled={mfa.formState.isSubmitting} className={`${primaryBtn} w-full`}>
            {mfa.formState.isSubmitting && <Spinner />} Verify
          </button>
          <button type="button" onClick={() => { setStep("credentials"); setError(null); }} className="text-sm text-muted hover:text-fg">Back</button>
        </form>
      </Card>
    );
  }

  if (mode === "otp") {
    return (
      <Card>
        <h1 className="text-2xl font-extrabold">Login</h1>
        <p className="mt-1 mb-4 text-sm text-muted">We&rsquo;ll email a 6-digit code to your registered address.</p>
        <OtpEntry
          purpose="login"
          onVerified={({ hasProfile }) => {
            if (hasProfile) goHome();
            else { router.push("/signup/profile"); router.refresh(); }
          }}
        />
        <button type="button" onClick={() => { setMode("password"); setError(null); }} className="mt-5 w-full text-center text-sm text-muted hover:text-fg">
          Use your password instead
        </button>
      </Card>
    );
  }

  return (
    <Card>
      <h1 className="text-2xl font-extrabold">Login</h1>
      <p className="mt-1 mb-5 text-sm text-muted">Enter your details to login.</p>

      <form onSubmit={creds.handleSubmit(submitCreds)} noValidate className="grid gap-4">
        <Field label="Username or Email" error={creds.formState.errors.identifier?.message}>
          <input
            {...creds.register("identifier")}
            placeholder="Enter your @username or email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            className={inputCls}
          />
        </Field>

        <div className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="login-password" className="text-sm font-medium">Password</label>
            <Link href="/forgot-password" className="text-xs text-muted hover:text-lime-400">Forgot password?</Link>
          </div>
          <div className="relative">
            <input
              {...creds.register("password")}
              id="login-password"
              type={showPw ? "text" : "password"}
              autoComplete="current-password"
              className={`${inputCls} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-400"
            >
              {showPw ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
          {creds.formState.errors.password?.message && (
            <p className="text-xs text-red-400">{creds.formState.errors.password.message}</p>
          )}
        </div>

        {error && <ErrorBox>{error}</ErrorBox>}

        <button disabled={creds.formState.isSubmitting} className={`${primaryBtn} w-full`}>
          {creds.formState.isSubmitting && <Spinner />} Log In
        </button>
      </form>

      <button type="button" onClick={() => { setMode("otp"); setError(null); }} className="mt-3 w-full text-center text-sm text-muted hover:text-lime-400">
        Use an email code instead
      </button>

      {(google || apple) && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" />OR<span className="h-px flex-1 bg-line" />
          </div>
          <div className="grid gap-2">
            {google && (
              <a href="/api/auth/oauth/google" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-4 text-sm font-medium hover:bg-ink-850">
                Continue with Google
              </a>
            )}
            {apple && (
              <a href="/api/auth/oauth/apple" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-4 text-sm font-medium hover:bg-ink-850">
                Continue with Apple
              </a>
            )}
          </div>
        </>
      )}

      <p className="mt-6 border-t border-line pt-4 text-center text-sm text-muted">
        Don&rsquo;t have an account yet? <Link href="/signup" className="font-semibold text-lime-400 hover:underline">Sign up</Link>
      </p>
    </Card>
  );
}
