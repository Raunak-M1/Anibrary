import { BannerQueueActions } from "@/components/admin/BannerQueueActions";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabaseConfigured } from "@/lib/config";

export const dynamic = "force-dynamic";

interface QueueRow { user_id: string; path: string; created_at: string; signedUrl: string | null; username: string; displayName: string }

export default async function AdminBanners() {
  await requireOwnerPage();
  if (!supabaseConfigured()) {
    return <p className="text-sm text-muted">The database is not configured on this deployment.</p>;
  }

  const db = createAdminClient();
  const { data: queue } = await db.from("profile_banner_queue").select("user_id,path,created_at").order("created_at").limit(50);

  const rows: QueueRow[] = [];
  for (const q of queue ?? []) {
    const { data: p } = await db.from("profiles").select("username,display_name").eq("id", q.user_id as string).maybeSingle();
    const signed = await db.storage.from("banners-pending").createSignedUrl(q.path as string, 300);
    rows.push({
      user_id: q.user_id as string,
      path: q.path as string,
      created_at: q.created_at as string,
      signedUrl: signed.data?.signedUrl ?? null,
      username: (p?.username as string) ?? "unknown",
      displayName: (p?.display_name as string) ?? "Member",
    });
  }

  return (
    <div className="grid max-w-3xl gap-5">
      <h1 className="text-2xl font-extrabold">Profile banners</h1>
      <p className="text-sm text-muted">
        Images wait in a private bucket and are not visible to anyone until you approve them.
        Approving copies the file to the public bucket and sets it on the member&rsquo;s profile.
      </p>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line p-5 text-sm text-muted">Nothing is waiting for review.</p>
      ) : (
        <ul className="grid gap-4">
          {rows.map((r) => (
            <li key={r.user_id} className="rounded-2xl border border-line bg-ink-850 p-4">
              <p className="text-sm font-semibold">{r.displayName} <span className="text-muted">@{r.username}</span></p>
              <p className="text-xs text-muted">Uploaded {new Date(r.created_at).toLocaleString()}</p>
              {r.signedUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={r.signedUrl} alt={`Banner submitted by @${r.username}`} className="mt-3 aspect-[16/9] w-full rounded-xl border border-line object-cover" />
              ) : (
                <p className="mt-3 text-xs text-danger">Couldn&rsquo;t generate a preview for this file.</p>
              )}
              <BannerQueueActions userId={r.user_id} username={r.username} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
