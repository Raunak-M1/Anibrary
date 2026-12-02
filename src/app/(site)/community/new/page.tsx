import type { Metadata } from "next";
import { NewPostForm } from "@/components/community/CommunityForms";
import { requireFeature } from "@/lib/features";
import { requireProfile } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New post", robots: { index: false } };

export default async function NewPostPage() {
  await requireFeature("community");
  await requireProfile("/community/new");
  const sb = await createUserClient();
  const { data } = await sb.from("community_categories").select("id,name").order("sort_order");
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <h1 className="mb-4 text-2xl font-extrabold">New post</h1>
      <NewPostForm categories={(data ?? []).map((c) => ({ id: c.id as number, name: c.name as string }))} />
    </div>
  );
}
