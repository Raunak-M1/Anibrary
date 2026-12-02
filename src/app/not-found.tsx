import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-24 text-center">
      <p className="text-6xl font-extrabold text-lime-400">404</p>
      <h1 className="mt-3 text-xl font-bold">Page not found</h1>
      <p className="mt-2 text-sm text-muted">That page doesn’t exist or has been removed.</p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-on-accent hover:bg-lime-300">Back home</Link>
    </div>
  );
}
