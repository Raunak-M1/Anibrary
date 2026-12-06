import type { Metadata } from "next";
import Link from "next/link";
import { UserSearch } from "@/components/social/UserSearch";
import { requireFeature } from "@/lib/features";

export const metadata: Metadata = { title: "Find Users Profiles", robots: { index: false } };

export default async function FindUsersPage() {
  await requireFeature("community");
  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:px-6">
      <Link href="/community" className="text-sm text-muted hover:text-lime-400">← Community</Link>
      <h1 className="mt-2 text-2xl font-extrabold">Find Users Profiles</h1>
      <p className="mt-1 mb-5 text-sm text-muted">Search by username or name.</p>
      <UserSearch />
    </div>
  );
}
