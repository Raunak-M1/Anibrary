import Link from "next/link";
import { LogIn } from "lucide-react";

/** Contextual prompt for protected features. Shown inline; never a popup, never a forced redirect for browsing. */
export function LoginRequired({ feature, next }: { feature: string; next: string }) {
  return (
    <div className="mx-auto my-16 grid max-w-md justify-items-center gap-3 rounded-2xl border border-line bg-ink-850 p-8 text-center">
      <LogIn className="text-lime-400" aria-hidden />
      <h1 className="text-xl font-bold">Sign in to see {feature}</h1>
      <p className="text-sm text-muted">Everything else on ANIBRARY works without an account. An account just lets you save {feature} across devices.</p>
      <div className="mt-2 flex gap-2">
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300">Sign in</Link>
        <Link href="/signup" className="rounded-lg border border-line px-4 py-2 text-sm hover:border-lime-400/60">Create account</Link>
      </div>
    </div>
  );
}
