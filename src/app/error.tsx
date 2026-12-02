"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // The error message is intentionally not shown: it can leak internals. `digest` links to server logs.
  return (
    <div role="alert" className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">The page failed to load. This is on our side.</p>
      <button onClick={reset} className="mt-6 rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300">Try again</button>
    </div>
  );
}
