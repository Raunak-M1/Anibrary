import { requireFeature } from "@/lib/features";
import type { Metadata } from "next";
import Link from "next/link";
import { supabaseConfigured } from "@/lib/config";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Leaderboard" };
export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  await requireFeature("leaderboard");
  if (!supabaseConfigured()) return <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-muted">The leaderboard needs the database to be configured.</div>;
  const { data, error } = await (await createUserClient()).rpc("leaderboard", { max_rows: 25 });
  const rows = (data ?? []) as { username: string; display_name: string; episodes: number; posts: number; score: number }[];
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-extrabold">Leaderboard</h1>
      <p className="mt-1 text-sm text-muted">Score = completed episodes (max 2,000) + 5 × community posts (max 200). Only members with public profiles appear.</p>
      {error ? <p role="alert" className="mt-6 text-sm text-muted">Couldn’t load the leaderboard. <Link href="/leaderboard" className="underline">Retry</Link></p>
        : rows.filter((r) => r.score > 0).length === 0 ? <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">No scores yet — watch episodes or post in the community to get on the board.</p> : (
        <ol className="mt-6 divide-y divide-line rounded-xl border border-line bg-ink-850">
          {rows.filter((r) => r.score > 0).map((r, i) => (
            <li key={r.username} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="w-6 text-right font-bold text-lime-400">{i + 1}</span>
              <Link href={`/profile/${r.username}`} className="min-w-0 flex-1 truncate font-medium hover:text-lime-400">{r.display_name} <span className="text-xs text-muted">@{r.username}</span></Link>
              <span className="text-xs text-muted">{r.episodes} eps · {r.posts} posts</span>
              <span className="w-14 text-right font-semibold">{r.score}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
