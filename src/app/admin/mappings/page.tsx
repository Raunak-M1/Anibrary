import Link from "next/link";
import { requireOwnerPage } from "@/lib/owner/runtime";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
interface Src { id: string; episode_id: string; server_id: string; provider_type: string; enabled: boolean; qualities: number[]; audio_tracks: { kind: string; languages: { code: string } | null }[] }

/** Read-only overview: which episode has a working source on which server. Spot gaps without opening every source. */
export default async function Mappings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwnerPage();
  const animeId = (await searchParams).anime ?? "";
  const db = createAdminClient();
  const { data: list } = await db.from("anime").select("id,title").order("title").limit(300);
  const picked = UUID.test(animeId) ? animeId : "";
  let body: React.ReactNode = <p className="text-sm text-muted">Choose an anime to see its servers and sources.</p>;
  if (picked) {
    const [seasons, servers] = await Promise.all([
      db.from("seasons").select("id,number,title,episodes(id,number,title,is_published)").eq("anime_id", picked).order("number"),
      db.from("video_servers").select("id,label,enabled").order("sort_order"),
    ]);
    const epIds = (seasons.data ?? []).flatMap((s) => ((s.episodes ?? []) as { id: string }[]).map((e) => e.id));
    const { data: src } = epIds.length ? await db.from("video_sources").select("id,episode_id,server_id,provider_type,enabled,qualities,audio_tracks(kind,languages(code))").in("episode_id", epIds) : { data: [] };
    const by = new Map<string, Src[]>();
    for (const s of (src ?? []) as unknown as Src[]) { const k = `${s.episode_id}:${s.server_id}`; by.set(k, [...(by.get(k) ?? []), s]); }
    const sv = servers.data ?? [];
    const noSource = epIds.filter((id) => !((src ?? []) as unknown as Src[]).some((s) => s.episode_id === id && s.enabled)).length;
    body = (
      <div className="grid gap-5">
        <p className="text-sm">{epIds.length} episode(s) · <span className={noSource ? "text-danger" : "text-lime-400"}>{noSource} without an enabled source</span></p>
        {(seasons.data ?? []).map((s) => (
          <section key={s.id as string} className="overflow-x-auto rounded-xl border border-line bg-ink-850">
            <h2 className="px-4 py-2 font-bold">{(s.title as string | null) ?? `Season ${s.number as number}`}</h2>
            <table className="w-full min-w-[32rem] text-left text-xs">
              <thead className="text-muted"><tr><th className="px-4 py-2">Episode</th>{sv.map((x) => <th key={x.id as string} className="px-2 py-2">{x.label as string}{x.enabled ? "" : " (off)"}</th>)}</tr></thead>
              <tbody>{((s.episodes ?? []) as { id: string; number: number | string; title: string | null; is_published: boolean }[]).sort((a, b) => Number(a.number) - Number(b.number)).map((e) => (
                <tr key={e.id} className="border-t border-line align-top">
                  <td className="px-4 py-2"><Link href={`/admin/episodes/${e.id}`} className="hover:text-lime-400">Ep {Number(e.number)}</Link>{!e.is_published && <span className="ml-1 text-muted">(draft)</span>}</td>
                  {sv.map((x) => { const cell = by.get(`${e.id}:${x.id as string}`) ?? []; return (
                    <td key={x.id as string} className="px-2 py-2">{cell.length === 0 ? <span className="text-muted">—</span> : cell.map((c) => (
                      <Link key={c.id} href={`/admin/sources/${c.id}`} className={`block hover:underline ${c.enabled ? "text-lime-300" : "text-danger"}`}>
                        {c.provider_type}{c.qualities?.length ? ` ${Math.max(...c.qualities)}p` : ""}{c.audio_tracks?.length ? ` · ${[...new Set(c.audio_tracks.map((a) => `${a.languages?.code ?? "?"}/${a.kind}`))].join(" ")}` : ""}{c.enabled ? "" : " (off)"}</Link>))}</td>); })}
                </tr>))}</tbody>
            </table>
          </section>))}
        <p className="text-xs text-muted">Shows what is stored. It does not test whether a URL actually plays.</p>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-extrabold">Server mappings &amp; source availability</h1>
      <form className="flex flex-wrap gap-2"><label className="sr-only" htmlFor="a">Anime</label>
        <select id="a" name="anime" defaultValue={picked} className="h-10 max-w-sm rounded-lg border border-line bg-ink-850 px-3 text-sm"><option value="">— choose an anime —</option>{(list ?? []).map((a) => <option key={a.id as string} value={a.id as string}>{a.title as string}</option>)}</select>
        <button className="h-10 rounded-lg border border-line px-4 text-sm">Show</button></form>
      {body}
    </div>
  );
}
