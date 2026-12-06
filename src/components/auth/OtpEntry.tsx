"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api, msg } from "@/lib/client/api";
import { emailSchema, otpSchema } from "@/lib/validation";
import { ErrorBox, Field, OkBox, Spinner, ghostBtn, inputCls, primaryBtn } from "./ui";
import { CodeBoxes } from "./CodeBoxes";

const RESEND_COOLDOWN = 60;
const EmailForm = z.object({ email: emailSchema });
const CodeForm = z.object({ code: otpSchema });

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Email → 6-digit code flow shared by signup (page 1) and the OTP backup login.
 * Enforces nothing itself: the server rate-limits, caps attempts, and decides expiry. This only reflects it.
 */
export function OtpEntry({ purpose, onVerified }: { purpose: "signup" | "login"; onVerified: (r: { hasProfile: boolean }) => void }) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [expires, setExpires] = useState(0);

  const emailForm = useForm<z.infer<typeof EmailForm>>({ resolver: zodResolver(EmailForm) });
  const codeForm = useForm<z.infer<typeof CodeForm>>({ resolver: zodResolver(CodeForm) });

  useEffect(() => {
    if (cooldown <= 0 && expires <= 0) return;
    const t = setInterval(() => { setCooldown((c) => Math.max(c - 1, 0)); setExpires((e) => Math.max(e - 1, 0)); }, 1000);
    return () => clearInterval(t);
  }, [cooldown, expires]);

  async function send(addr: string, resend = false) {
    setError(null); setInfo(null);
    const r = await api<{ expiresInSeconds?: number; retryAfterSeconds?: number }>("/api/auth/otp/send", "POST", { email: addr, purpose });
    if (r.ok) {
      setEmail(addr); setStep("code"); setCooldown(RESEND_COOLDOWN); setExpires(r.data.expiresInSeconds ?? 3600);
      setInfo(resend ? "A new code was sent." : `We sent a 6-digit code to ${addr}.`);
      codeForm.reset();
      return true;
    }
    if (r.status === 429 && r.data.retryAfterSeconds) setCooldown(r.data.retryAfterSeconds);
    setError(msg(r));
    return false;
  }

  async function verify(v: z.infer<typeof CodeForm>) {
    setError(null);
    const r = await api<{ hasProfile?: boolean }>("/api/auth/otp/verify", "POST", { email, token: v.code });
    if (r.ok) return onVerified({ hasProfile: !!r.data.hasProfile });
    setError(msg(r));
    codeForm.reset();
  }

  if (step === "email") {
    return (
      <form onSubmit={emailForm.handleSubmit((v) => send(v.email))} noValidate className="grid gap-4">
        <Field label="Email" error={emailForm.formState.errors.email?.message}>
          <input {...emailForm.register("email")} type="email" autoComplete="email" inputMode="email" className={inputCls} />
        </Field>
        {error && <ErrorBox>{error}</ErrorBox>}
        <button disabled={emailForm.formState.isSubmitting} className={primaryBtn}>{emailForm.formState.isSubmitting && <Spinner />} Continue</button>
      </form>
    );
  }

  return (
    <form onSubmit={codeForm.handleSubmit(verify)} noValidate className="grid gap-4">
      {info && <OkBox>{info}</OkBox>}
      <div className="grid gap-2">
        <p className="text-sm text-muted">We&rsquo;ve sent a 6-digit code to <span className="text-fg">{email}</span></p>
        <CodeBoxes value={codeForm.watch("code") ?? ""} onChange={(v) => codeForm.setValue("code", v, { shouldValidate: v.length === 6 })} />
        {codeForm.formState.errors.code?.message && <p className="text-xs text-danger">{codeForm.formState.errors.code.message}</p>}
      </div>
      <p className="text-xs text-muted" aria-live="polite">
        {expires > 0 ? <>Code expires in <span className="tabular-nums text-fg">{mmss(expires)}</span>.</> : "This code has expired. Request a new one."}
      </p>
      {error && <ErrorBox>{error}</ErrorBox>}
      <button disabled={codeForm.formState.isSubmitting || expires <= 0} className={primaryBtn}>{codeForm.formState.isSubmitting && <Spinner />} Verify</button>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={cooldown > 0} onClick={() => void send(email, true)} className={ghostBtn}>{cooldown > 0 ? `Resend in ${cooldown}s` : "Didn\u2019t get the code? Resend"}</button>
        <button type="button" onClick={() => { setStep("email"); setError(null); setInfo(null); }} className="text-sm text-muted hover:text-fg">Edit email</button>
      </div>
    </form>
  );
}
