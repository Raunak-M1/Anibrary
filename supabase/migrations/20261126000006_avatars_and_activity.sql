-- Part 3: avatar storage, server-only avatar_url, and visibility-aware recent activity on profiles.

-- ── Public avatar bucket. Reads are public (CDN URL). There is NO insert/update/delete policy for users on
--    storage.objects, so with RLS on, only the server (service role, after validating the file) can write.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 524288, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 524288, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
  end if;
end $$;

-- ── Users can no longer point avatar_url at any https address. The upload endpoint sets it after validation.
revoke update (avatar_url) on public.profiles from authenticated;

-- ── Who may see someone's watching activity (recently watched). Mirrors can_view_watchlist.
create or replace function public.can_view_activity(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target and p.status <> 'banned'
      and (p.id = auth.uid() or p.activity_visibility = 'public'
           or (p.activity_visibility = 'members' and auth.uid() is not null))
  );
$$;

-- Recently watched episodes for a profile. Returns rows only when BOTH the profile and the activity are visible
-- to the caller, so a private profile or private activity looks the same as "nothing watched".
create or replace function public.profile_recent_activity(target uuid, max_rows integer default 8)
returns table (anime_slug text, anime_title text, poster_url text, episode_number numeric, watched_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.slug, a.title, a.poster_url, e.number, w.updated_at
  from public.watch_progress w
  join public.episodes e on e.id = w.episode_id and e.is_published
  join public.seasons s on s.id = e.season_id
  join public.anime a on a.id = s.anime_id and a.archived_at is null
  where w.user_id = target
    and public.can_view_profile(target) and public.can_view_activity(target)
  order by w.updated_at desc
  limit least(greatest(max_rows, 1), 20);
$$;

revoke all on function public.can_view_activity(uuid) from public;
revoke all on function public.profile_recent_activity(uuid, integer) from public;
grant execute on function public.can_view_activity(uuid) to anon, authenticated;
grant execute on function public.profile_recent_activity(uuid, integer) to anon, authenticated;
