-- Part 3 of 3 — run after Part 2. Converts live watchlist data to the two automatic statuses.
--   planning  -> moved into each member's Watch later, then removed from the watchlist
--   completed -> watched
--   dropped   -> stays in the library with no status
-- Safe to run once; running it again is a no-op because no old values remain.

do $$
declare c record;
begin
  -- 1. Make status nullable so "dropped" rows can stay without a status.
  begin
    alter table public.user_watchlists alter column status drop not null;
  exception when others then null;
  end;

  -- 2. Drop whatever check constraint currently restricts status.
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'public' and rel.relname = 'user_watchlists'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%status%'
  loop
    execute format('alter table public.user_watchlists drop constraint %I', c.conname);
  end loop;

  -- 3. Move every 'planning' row into that member's Watch later list.
  insert into public.playlists(user_id, name, is_public, kind)
  select distinct w.user_id, 'Watch later', false, 'watch_later'
  from public.user_watchlists w
  where w.status = 'planning'
    and not exists (select 1 from public.playlists p where p.user_id = w.user_id and p.kind = 'watch_later')
  on conflict do nothing;

  insert into public.playlist_items(playlist_id, anime_id, position, added_at)
  select p.id, w.anime_id, 0, w.added_at
  from public.user_watchlists w
  join public.playlists p on p.user_id = w.user_id and p.kind = 'watch_later'
  where w.status = 'planning'
  on conflict do nothing;

  delete from public.user_watchlists where status = 'planning';

  -- 4. Remap the rest.
  update public.user_watchlists set status = 'watched' where status = 'completed';
  update public.user_watchlists set status = null     where status = 'dropped';

  -- 5. Re-apply the narrow constraint.
  alter table public.user_watchlists
    add constraint user_watchlists_status_check
    check (status is null or status in ('watching','watched'));
end $$;

-- VERIFY (expect: only 'watching', 'watched' or NULL)
-- select status, count(*) from public.user_watchlists group by status order by 1;
-- select count(*) as moved_to_watch_later from public.playlist_items i
--   join public.playlists p on p.id = i.playlist_id where p.kind = 'watch_later';
