"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto grid max-w-md gap-4 px-4 py-20 text-center">
      <h1 className="text-xl font-extrabold">Something went wrong</h1>
      <p className="text-sm text-muted">
        This page could not load. It is usually temporary, so please try again.
      </p>
      <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-lime-400 px-5 text-sm font-bold hover:bg-lime-300 sm:w-fit"
        >
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line px-5 text-sm text-muted hover:text-fg sm:w-fit"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
