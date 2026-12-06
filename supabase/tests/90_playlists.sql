-- Playlists: structure, RLS and the 100-limit. Run with the service role.
-- Each check raises on failure, so a silent run means everything passed.

do $$
begin
  if not exists (select 1 from pg_tables where schemaname='public' and tablename='playlists' and rowsecurity) then
    raise exception 'playlists has no RLS';
  end if;
  if not exists (select 1 from pg_tables where schemaname='public' and tablename='playlist_items' and rowsecurity) then
    raise exception 'playlist_items has no RLS';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='playlists') < 4 then
    raise exception 'playlists is missing policies';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and tablename='playlist_items') < 4 then
    raise exception 'playlist_items is missing policies';
  end if;
  if not exists (select 1 from pg_trigger where tgname='playlists_guard') then
    raise exception 'the 100-playlist trigger is missing';
  end if;
  if not exists (select 1 from pg_trigger where tgname='playlists_no_delete_default') then
    raise exception 'the undeletable-default trigger is missing';
  end if;
  if exists (
    select 1 from public.user_watchlists where status is not null and status not in ('watching','watched')
  ) then
    raise exception 'old watch statuses still exist';
  end if;
end $$;

-- VERIFY (expect: watching, watched or NULL only)
-- select status, count(*) from public.user_watchlists group by status order by 1;
