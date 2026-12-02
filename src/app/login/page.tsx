import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-[70dvh] place-items-center px-4 py-12">
      {/* useSearchParams in LoginForm requires a Suspense boundary */}
      <Suspense fallback={<div className="skeleton h-80 w-full max-w-sm" aria-busy="true" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
