import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSocialFlags } from "@/lib/auth/social";

export const metadata: Metadata = { title: "Login" };

export default async function LoginPage() {
  const social = await getSocialFlags();
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4 py-12">
      {/* useSearchParams in LoginForm requires a Suspense boundary */}
      <Suspense fallback={<div className="skeleton h-80 w-full max-w-sm" aria-busy="true" />}>
        <LoginForm google={social.google} apple={social.apple} />
      </Suspense>
    </div>
  );
}
