"use client";

import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { OtpEntry } from "./OtpEntry";
import { Card, OkBox, primaryBtn } from "./ui";

export function SignupEmail() {
  const [verified, setVerified] = useState<{ hasProfile: boolean } | null>(null);
  return (
    <Card>
      <h1 className="text-2xl font-extrabold">Create your Anibrary account</h1>
      <p className="mt-1 mb-4 text-sm text-muted">Step 1 of 2 — verify your email.</p>
      {verified ? (
        <div className="grid gap-4">
          <OkBox><MailCheck size={0} className="hidden" aria-hidden />Email verified.</OkBox>
          <Link href={verified.hasProfile ? "/" : "/signup/profile"} className={primaryBtn}>Continue</Link>
        </div>
      ) : (
        <OtpEntry purpose="signup" onVerified={setVerified} />
      )}
      <p className="mt-4 text-center text-sm text-muted">Already have an account? <Link href="/login" className="text-lime-400 hover:underline">Sign in</Link></p>
    </Card>
  );
}
