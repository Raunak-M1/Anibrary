"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { api, msg } from "@/lib/client/api";
import { MIN_AGE, USERNAME_RE, ageFromDob, profileSchema, type ProfileInput } from "@/lib/validation";
import { Card, ErrorBox, Field, Spinner, inputCls, primaryBtn } from "./ui";

type Avail = { state: "idle" } | { state: "checking" } | { state: "invalid"; message: string } | { state: "available" } | { state: "taken"; suggestions: string[] };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1900 + 1 }, (_, i) => THIS_YEAR - i);
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function Stepper({ current }: { current: 2 | 3 }) {
  return (
    <ol className="mb-5 flex items-center gap-2" aria-label="Sign-up progress">
      {["Email", "Profile", "Password"].map((label, i) => {
        const n = i + 1;
        const done = n <= current;
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2">
            <span aria-current={n === current ? "step" : undefined} className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? "bg-lime-400 text-[#0a0f02]" : "border border-line text-muted"}`}>{n}</span>
            <span className={`truncate text-xs ${n === current ? "text-fg" : "text-muted"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 text-xs ${ok ? "text-lime-300" : "text-muted"}`}>
      <span aria-hidden>{ok ? "✓" : "○"}</span>
      {children}
    </li>
  );
}

export function SignupProfileForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const form = useForm<z.input<typeof profileSchema>, unknown, ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: defaultName },
    mode: "onBlur",
  });
  const [stage, setStage] = useState<"profile" | "password">("profile");
  const [avail, setAvail] = useState<Avail>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [dobError, setDobError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [showPw2, setShowPw2] = useState(false);
  const username = form.watch("username") ?? "";
  const password = String(form.watch("password") ?? "");
  const confirmPassword = String(form.watch("confirmPassword") ?? "");

  // Debounced, cancellable availability check. Advisory only — the server re-checks and the DB index decides.
  useEffect(() => {
    const u = String(username).trim();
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
      } catch { if (!ctrl.signal.aborted) setAvail({ state: "idle" }); }
    }, 400);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [username]);

  async function nextStep() {
    setError(null);
    setDobError(null);
    const ok = await form.trigger(["name", "username"]);
    const v = form.getValues();
    const y = Number(v.dobYear), m = Number(v.dobMonth), d = Number(v.dobDay);
    if (!y || !m || !d) { setDobError("Choose your date of birth"); return; }
    const age = ageFromDob(y, m, d);
    if (age === null) { setDobError("Enter a real date of birth"); return; }
    if (age < MIN_AGE) { setDobError(`You must be at least ${MIN_AGE} to create an account.`); return; }
    if (!ok) return;
    if (avail.state === "taken") { setError("Choose an available username first."); return; }
    setStage("password");
  }

  async function submit(v: ProfileInput) {
    setError(null);
    const r = await api<{ redirect?: string; suggestions?: string[] }>("/api/auth/signup/profile", "POST", v);
    if (r.ok) { router.push(r.data.redirect ?? "/"); return router.refresh(); }
    if (r.status === 409 && r.data.suggestions) { setAvail({ state: "taken", suggestions: r.data.suggestions }); setError(msg(r)); setStage("profile"); return; }
    if (r.status === 403) { setError(msg(r)); setStage("profile"); return; }
    if (r.status === 401) { setError("Your verification expired. Please start again."); return; }
    setError(msg(r));
  }

  const e = form.formState.errors;
  const selectCls = `${inputCls} appearance-none`;

  if (stage === "password") {
    return (
      <Card className="max-w-md">
        <Stepper current={3} />
        <h1 className="text-2xl font-extrabold">Create a password</h1>
        <p className="mt-1 mb-5 text-sm text-muted">Choose a password to protect your account.</p>
        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="su-pw" className="text-sm font-medium">Password</label>
            <div className="relative">
              <input {...form.register("password")} id="su-pw" type={showPw ? "text" : "password"} autoComplete="new-password" autoFocus className={`${inputCls} pr-12`} />
              <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-muted hover:text-fg">
                {showPw ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            <ul className="mt-1 grid gap-1">
              <Rule ok={password.length >= 10}>At least 10 characters</Rule>
              <Rule ok={/[A-Za-z]/.test(password)}>At least one letter</Rule>
              <Rule ok={/\d/.test(password)}>At least one number</Rule>
            </ul>
          </div>

          <div className="grid gap-1.5">
            <label htmlFor="su-pw2" className="text-sm font-medium">Confirm password</label>
            <div className="relative">
              <input {...form.register("confirmPassword")} id="su-pw2" type={showPw2 ? "text" : "password"} autoComplete="new-password" className={`${inputCls} pr-12`} />
              <button type="button" onClick={() => setShowPw2((s) => !s)} aria-label={showPw2 ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 inline-flex w-12 items-center justify-center text-muted hover:text-fg">
                {showPw2 ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            {confirmPassword.length > 0 && confirmPassword !== password && <p className="text-xs text-danger">Passwords don&rsquo;t match</p>}
            {e.confirmPassword?.message && <p className="text-xs text-danger">{e.confirmPassword.message}</p>}
          </div>

          {error && <ErrorBox>{error}</ErrorBox>}

          <button disabled={form.formState.isSubmitting} className={`${primaryBtn} w-full`}>
            {form.formState.isSubmitting && <Spinner />} Create account
          </button>
          <button type="button" onClick={() => { setStage("profile"); setError(null); }} className="text-sm text-muted hover:text-fg">← Back</button>
        </form>
      </Card>
    );
  }

  return (
    <Card className="max-w-md">
      <Stepper current={2} />
      <h1 className="text-2xl font-extrabold">Tell us about you</h1>
      <p className="mt-1 mb-5 text-sm text-muted">Set up your profile details.</p>
      <div className="grid gap-4">
        <Field label="Full name" error={e.name?.message}>
          <input {...form.register("name")} autoComplete="name" className={inputCls} />
        </Field>

        <Field label="Username" error={e.username?.message}
          hint={
            <span className="text-xs" aria-live="polite">
              {avail.state === "checking" && <span className="text-muted">Checking…</span>}
              {avail.state === "available" && <span className="text-lime-300">✓ Available</span>}
              {avail.state === "invalid" && <span className="text-danger">{avail.message}</span>}
              {avail.state === "idle" && <span className="text-muted">3–20 characters: letters, numbers or underscore.</span>}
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
          <div className="relative">
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 inline-flex items-center text-muted">@</span>
            <input {...form.register("username")} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} className={`${inputCls} pl-7`} />
          </div>
        </Field>

        <fieldset className="grid gap-1.5">
          <legend className="mb-1 text-sm font-medium">Date of birth</legend>
          <div className="grid grid-cols-3 gap-2">
            <select {...form.register("dobDay")} aria-label="Day" defaultValue="" className={selectCls}>
              <option value="" disabled>Day</option>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select {...form.register("dobMonth")} aria-label="Month" defaultValue="" className={selectCls}>
              <option value="" disabled>Month</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select {...form.register("dobYear")} aria-label="Year" defaultValue="" className={selectCls}>
              <option value="" disabled>Year</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {(dobError || e.dobDay?.message) && <p className="text-xs text-danger">{dobError ?? e.dobDay?.message}</p>}
          <p className="text-xs text-muted">We only keep your age, not the full date.</p>
        </fieldset>

        {error && <ErrorBox>{error}</ErrorBox>}

        <button type="button" onClick={nextStep} disabled={avail.state === "checking"} className={`${primaryBtn} w-full`}>Continue</button>
      </div>
    </Card>
  );
}
