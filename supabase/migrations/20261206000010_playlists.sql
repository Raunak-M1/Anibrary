-- Part 1 of 3 — run first. Playlists, items, the 100-playlist limit and RLS.
-- Safe to run twice: every object is guarded.

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  is_public boolean not null default false,
  kind text not null default 'custom' check (kind in ('custom','watch_later')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists playlists_user on public.playlists(user_id, created_at desc);
create unique index if not exists playlists_watch_later_one on public.playlists(user_id) where kind = 'watch_later';
create index if not exists playlists_public on public.playlists(user_id) where is_public;

create table if not exists public.playlist_items (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  anime_id uuid not null references public.anime(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, anime_id)
);
create index if not exists playlist_items_order on public.playlist_items(playlist_id, position, added_at);

-- Limits and invariants live in the database, not only in the page.
create or replace function public.playlists_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.kind,'custom') = 'custom'
       and (select count(*) from public.playlists p where p.user_id = new.user_id and p.kind = 'custom') >= 100 then
      raise exception 'playlist_limit' using errcode = 'P0001';
    end if;
  else
    if old.kind is distinct from new.kind then
      raise exception 'playlist_kind_locked' using errcode = 'P0001';
    end if;
    new.updated_at := now();
  end if;
  if new.kind = 'watch_later' then new.is_public := false; end if;  -- Watch later is always private
  new.name := btrim(new.name);
  return new;
end $$;
drop trigger if exists playlists_guard on public.playlists;
create trigger playlists_guard before insert or update on public.playlists
  for each row execute function public.playlists_guard();

create or replace function public.playlists_block_default_delete() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.kind = 'watch_later' then
    raise exception 'playlist_undeletable' using errcode = 'P0001';
  end if;
  return old;
end $$;
drop trigger if exists playlists_no_delete_default on public.playlists;
create trigger playlists_no_delete_default before delete on public.playlists
  for each row execute function public.playlists_block_default_delete();

-- RLS: owner writes, public rows readable by everyone, private rows only by the owner.
alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;
revoke all on table public.playlists, public.playlist_items from anon, authenticated;

grant select on public.playlists to anon, authenticated;
-- `kind` is deliberately not grantable: only ensure_watch_later() may create the default list.
grant insert (user_id, name, is_public) on public.playlists to authenticated;
grant update (name, is_public) on public.playlists to authenticated;
grant delete on public.playlists to authenticated;

drop policy if exists "read own or public" on public.playlists;
create policy "read own or public" on public.playlists for select
  using (is_public or user_id = auth.uid());
drop policy if exists "create own" on public.playlists;
create policy "create own" on public.playlists for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists "update own" on public.playlists;
create policy "update own" on public.playlists for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own" on public.playlists;
create policy "delete own" on public.playlists for delete to authenticated
  using (user_id = auth.uid());

grant select on public.playlist_items to anon, authenticated;
grant insert (playlist_id, anime_id, position) on public.playlist_items to authenticated;
grant update (position) on public.playlist_items to authenticated;
grant delete on public.playlist_items to authenticated;

drop policy if exists "read" on public.playlist_items;
create policy "read" on public.playlist_items for select using (
  exists (select 1 from public.playlists p where p.id = playlist_id and (p.is_public or p.user_id = auth.uid()))
);
drop policy if exists "write own" on public.playlist_items;
create policy "write own" on public.playlist_items for insert to authenticated with check (
  public.is_active_user()
  and exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = auth.uid())
  and exists (select 1 from public.anime a where a.id = anime_id and a.archived_at is null)
);
drop policy if exists "reorder own" on public.playlist_items;
create policy "reorder own" on public.playlist_items for update to authenticated using (
  exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = auth.uid())
) with check (
  exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = auth.uid())
);
drop policy if exists "delete own" on public.playlist_items;
create policy "delete own" on public.playlist_items for delete to authenticated using (
  exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = auth.uid())
);

-- The only way a Watch later list is created. Idempotent.
create or replace function public.ensure_watch_later() returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if auth.uid() is null or not public.is_active_user() then return null; end if;
  select p.id into pid from public.playlists p where p.user_id = auth.uid() and p.kind = 'watch_later';
  if pid is null then
    insert into public.playlists(user_id, name, is_public, kind)
    values (auth.uid(), 'Watch later', false, 'watch_later')
    returning id into pid;
  end if;
  return pid;
end $$;
revoke all on function public.ensure_watch_later() from public, anon;
grant execute on function public.ensure_watch_later() to authenticated;

-- VERIFY (expect: two tables, both with rowsecurity = true)
-- select tablename, rowsecurity from pg_tables where schemaname='public' and tablename in ('playlists','playlist_items');
