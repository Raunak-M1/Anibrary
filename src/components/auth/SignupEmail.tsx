"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { OtpEntry } from "./OtpEntry";
import { Card, primaryBtn } from "./ui";

const steps = ["Email", "Profile", "Password"] as const;

function Stepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="mb-5 flex items-center gap-2" aria-label="Sign-up progress">
      {steps.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const done = n <= current;
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2">
            <span
              aria-current={n === current ? "step" : undefined}
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? "bg-lime-400 text-[#0a0f02]" : "border border-line text-muted"}`}
            >
              {n}
            </span>
            <span className={`truncate text-xs ${n === current ? "text-fg" : "text-muted"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Social buttons appear only when the matching switch is on in the admin panel. */
export function SignupEmail({ google = false, apple = false }: { google?: boolean; apple?: boolean }) {
  const router = useRouter();
  const [stage, setStage] = useState<"entry" | "email">("entry");
  const [agreed, setAgreed] = useState(false);

  if (stage === "email") {
    return (
      <Card>
        <button
          type="button"
          onClick={() => setStage("entry")}
          aria-label="Go back"
          className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-ink-850 hover:text-fg"
        >
          <ArrowLeft size={20} aria-hidden />
        </button>
        <Stepper current={1} />
        <h1 className="text-2xl font-extrabold">Create your account</h1>
        <p className="mt-1 mb-5 text-sm text-muted">Enter your email to get started.</p>
        <OtpEntry
          purpose="signup"
          onVerified={({ hasProfile }) => {
            router.push(hasProfile ? "/" : "/signup/profile");
            router.refresh();
          }}
        />
        <p className="mt-5 text-center text-sm text-muted">
          Already have an account? <Link href="/login" className="font-semibold text-lime-400 hover:underline">Log in</Link>
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <Link
        href="/"
        aria-label="Go back"
        className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-ink-850 hover:text-fg"
      >
        <ArrowLeft size={20} aria-hidden />
      </Link>

      <p className="text-sm font-black tracking-[0.12em] text-lime-400">ANIBRARY</p>
      <h1 className="mt-2 text-2xl font-extrabold">Create your account</h1>

      <div className="mt-6 grid gap-2.5">
        <button
          type="button"
          disabled={!agreed}
          onClick={() => setStage("email")}
          className={`${primaryBtn} w-full disabled:cursor-not-allowed disabled:opacity-50`}
        >
          Sign up with Email
        </button>

        {google && (
          <a
            href={agreed ? "/api/auth/oauth/google" : undefined}
            aria-disabled={!agreed}
            className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-4 text-sm font-medium hover:bg-ink-850 ${agreed ? "" : "pointer-events-none opacity-50"}`}
          >
            Sign up with Google
          </a>
        )}

        {apple && (
          <a
            href={agreed ? "/api/auth/oauth/apple" : undefined}
            aria-disabled={!agreed}
            className={`inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-4 text-sm font-medium hover:bg-ink-850 ${agreed ? "" : "pointer-events-none opacity-50"}`}
          >
            Sign up with Apple
          </a>
        )}
      </div>

      <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-lime-400"
        />
        <span className="text-muted">
          I agree to the{" "}
          <Link href="/terms" className="text-lime-400 hover:underline">Terms &amp; Conditions</Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-lime-400 hover:underline">Privacy Policy</Link>
        </span>
      </label>

      <p className="mt-6 border-t border-line pt-4 text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-semibold text-lime-400 hover:underline">Log in</Link>
      </p>
    </Card>
  );
}
