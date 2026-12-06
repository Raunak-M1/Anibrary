import Link from "next/link";
import { LockKeyhole } from "lucide-react";

export function LoginRequired({ feature, next }: { feature: string; next: string }) {
  return (
    <div className="mx-auto my-16 grid max-w-md justify-items-center gap-3 rounded-2xl border border-line bg-ink-850 p-8 text-center">
      <LockKeyhole className="text-lime-400" aria-hidden />
      <h1 className="text-xl font-bold">Login required</h1>
      <p className="text-sm text-muted">Please login to use {feature}. Browsing, search and community reading stay open without an account.</p>
      <Link href={`/login?next=${encodeURIComponent(next)}`} className="mt-2 inline-flex h-11 items-center justify-center rounded-lg bg-lime-400 px-5 text-sm font-semibold text-on-accent hover:bg-lime-300">
        Login
      </Link>
    </div>
  );
}