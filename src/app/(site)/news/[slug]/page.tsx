import { requireFeature } from "@/lib/features";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

async function load(slug: string) {
  if (!supabaseConfigured() || !/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const { data } = await (await createUserClient()).from("news_articles").select("title,category,body,published_at").eq("slug", slug).maybeSingle();
  return data;
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug);
  return a ? { title: a.title as string, description: (a.body as string).slice(0, 160) } : { title: "News" };
}

export default async function NewsArticle({ params }: Props) {
  await requireFeature("news");
  const a = await load((await params).slug);
  if (!a) notFound();
  return (
    <article className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link href="/news" className="text-sm text-muted hover:text-fg">← News</Link>
      <p className="mt-3 text-xs uppercase tracking-wider text-lime-400">{a.category as string} · {new Date(a.published_at as string).toLocaleDateString()}</p>
      <h1 className="mt-1 text-3xl font-extrabold">{a.title as string}</h1>
      <div className="mt-5 whitespace-pre-wrap break-words leading-relaxed">{a.body as string}</div>
    </article>
  );
}
