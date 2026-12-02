import type { ReactNode } from "react";
import { Loader2, TriangleAlert, CheckCircle2 } from "lucide-react";

export const inputCls = "h-11 w-full rounded-lg border border-line bg-ink-850 px-3 text-sm placeholder:text-muted focus:border-lime-400";
export const primaryBtn = "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-lime-400 px-5 font-semibold text-on-accent transition hover:bg-lime-300 disabled:opacity-60";
export const ghostBtn = "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm transition hover:border-lime-400/60 disabled:opacity-60";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`w-full max-w-sm rounded-2xl border border-line bg-ink-850 p-6 ${className}`}>{children}</div>;
}
export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">{label}
      {children}
      {hint}
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </label>
  );
}
export function ErrorBox({ children }: { children: ReactNode }) {
  return <p role="alert" className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm"><TriangleAlert size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />{children}</p>;
}
export function OkBox({ children }: { children: ReactNode }) {
  return <p role="status" className="flex items-start gap-2 rounded-lg border border-lime-400/40 bg-lime-400/10 p-3 text-sm text-lime-300"><CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />{children}</p>;
}
export const Spinner = () => <Loader2 size={16} className="animate-spin" aria-hidden />;
