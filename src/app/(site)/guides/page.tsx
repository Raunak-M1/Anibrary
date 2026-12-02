import { requireFeature } from "@/lib/features";
import type { Metadata } from "next";
import Link from "next/link";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Guides & FAQ", description: "How ANIBRARY works and answers to common questions." };
export const dynamic = "force-dynamic";

export default async function GuidesPage() {
  await requireFeature("guides");
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">Guides need the database to be configured.</div>;
  const { data, error } = await (await createUserClient()).from("guides").select("slug,title,body,is_faq").order("sort_order");
  const all = data ?? [];
  const faq = all.filter((g) => g.is_faq), guides = all.filter((g) => !g.is_faq);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Guides &amp; FAQ</h1>
      {error ? <p role="alert" className="mt-6 text-sm text-muted">Couldn’t load guides. <Link href="/guides" className="underline">Retry</Link></p>
        : all.length === 0 ? <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">No guides have been published yet. Need help? <Link href="/support" className="text-lime-400 underline">Contact support</Link>.</p> : (
        <>
          {guides.length > 0 && <section className="mt-6" aria-labelledby="g"><h2 id="g" className="mb-2 font-bold">Guides</h2>
            <div className="grid gap-2">{guides.map((g) => <details key={g.slug as string} className="rounded-xl border border-line bg-ink-850 p-4"><summary className="cursor-pointer font-medium">{g.title as string}</summary><div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-fg/90">{g.body as string}</div></details>)}</div></section>}
          {faq.length > 0 && <section className="mt-8" aria-labelledby="f"><h2 id="f" className="mb-2 font-bold">Frequently asked questions</h2>
            <div className="grid gap-2">{faq.map((g) => <details key={g.slug as string} className="rounded-xl border border-line bg-ink-850 p-4"><summary className="cursor-pointer font-medium">{g.title as string}</summary><div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-fg/90">{g.body as string}</div></details>)}</div></section>}
        </>
      )}
    </div>
  );
}
