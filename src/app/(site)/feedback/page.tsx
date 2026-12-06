import type { Metadata } from "next";
import Link from "next/link";
import { LoginRequired } from "@/components/auth/LoginRequired";
import { FeedbackForm } from "@/components/community/FeedbackForm";
import { getMe } from "@/lib/auth/session";
import { supabaseConfigured } from "@/lib/config";

export const metadata: Metadata = {
  title: "Share Feedback",
  robots: { index: false },
};
export const dynamic = "force-dynamic";

export default async function FeedbackPage() {
  if (!supabaseConfigured())
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">
        Feedback needs the database to be configured.
      </div>
    );

  const me = await getMe().catch(() => null);
  if (!me?.profile)
    return <LoginRequired feature="feedback" next="/feedback" />;

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Share Feedback</h1>
      <p className="mt-1 text-sm text-muted">
        Got a suggestion, spotted a problem, or just want to say something?
        We read everything.{" "}
        <Link href="/support" className="text-lime-400 underline">
          Need help instead?
        </Link>
      </p>

      <div className="mt-6 rounded-2xl border border-line bg-ink-850 p-5">
        <FeedbackForm />
      </div>
    </div>
  );
}
