import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export const metadata: Metadata = { title: "No access", robots: { index: false, follow: false } };

/** Shown to a signed-in member who opens an Owner-only area. (The page itself loads with HTTP 200; the App Router has no stable way to send 403 from a page.) */
export default function Forbidden() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <ShieldAlert className="mx-auto text-danger" size={36} aria-hidden />
      <h1 className="mt-4 text-2xl font-extrabold">403 — No access</h1>
      <p className="mt-2 text-sm text-muted">This area is only for the site owner. Your member account can’t open it.</p>
      <Link href="/" className="mt-6 inline-block rounded-lg border border-line px-4 py-2 text-sm hover:border-lime-400/60">Back to home</Link>
    </div>
  );
}
