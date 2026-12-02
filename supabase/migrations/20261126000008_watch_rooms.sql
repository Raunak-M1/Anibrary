-- Watch2gether: rooms, invite-code join, roster, chat, host-controlled playback state.
-- Playback sync is host → members through the database row (members poll it); nothing here streams video.

alter table public.watch_rooms add column if not exists state_updated_at timestamptz not null default now();

-- Hosts may only set the columns that make sense; host_id, id and created_at are fixed at creation.
revoke insert, update on public.watch_rooms from authenticated;
grant insert (host_id, invite_code, episode_id) on public.watch_rooms to authenticated;
grant update (episode_id, position_seconds, is_playing, closed_at, invite_code) on public.watch_rooms to authenticated;

create or replace function public.watch_rooms_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.watch_rooms r where r.host_id = new.host_id and r.closed_at is null) >= 3 then
      raise exception 'room_limit' using errcode = 'P0001';
    end if;
    new.state_updated_at := now();
  else
    if old.closed_at is not null and new.closed_at is null then raise exception 'room_closed' using errcode = 'P0001'; end if; -- a closed room stays closed
    if (new.episode_id, new.position_seconds, new.is_playing) is distinct from (old.episode_id, old.position_seconds, old.is_playing) then
      new.state_updated_at := now();
    end if;
  end if;
  if new.episode_id is not null and not exists (select 1 from public.episodes e where e.id = new.episode_id and e.is_published) then
    raise exception 'episode_unavailable' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists watch_rooms_guard on public.watch_rooms;
create trigger watch_rooms_guard before insert or update on public.watch_rooms for each row execute function public.watch_rooms_guard();

-- Joining: the invite code is checked here, never in the browser. Returns the room id, or null for any invalid/closed/full room (no hints).
create or replace function public.join_room(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare r public.watch_rooms;
begin
  if auth.uid() is null or not public.is_active_user() then return null; end if;
  select * into r from public.watch_rooms w where w.invite_code = code and w.closed_at is null;
  if not found then return null; end if;
  if r.host_id = auth.uid() then return r.id; end if;
  if not exists (select 1 from public.watch_room_members m where m.room_id = r.id and m.user_id = auth.uid())
     and (select count(*) from public.watch_room_members m where m.room_id = r.id) >= 19 then return null; end if; -- 20 people including the host
  insert into public.watch_room_members(room_id, user_id) values (r.id, auth.uid()) on conflict do nothing;
  return r.id;
end $$;
revoke all on function public.join_room(text) from public, anon;
grant execute on function public.join_room(text) to authenticated;

-- Roster for members only; shows names even when a profile is private (everyone in the room can already see each other).
create or replace function public.room_roster(room uuid) returns table (user_id uuid, username text, display_name text, is_host boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username::text, p.display_name, (p.id = r.host_id)
  from public.watch_rooms r
  join public.profiles p on p.id = r.host_id or p.id in (select m.user_id from public.watch_room_members m where m.room_id = r.id)
  where r.id = room and public.is_room_member(room)
  order by (p.id = r.host_id) desc, p.username;
$$;
revoke all on function public.room_roster(uuid) from public, anon;
grant execute on function public.room_roster(uuid) to authenticated;

-- The host can remove people; they can rejoin only with a code, so rotate the code after removing someone you don't want back.
create policy "host removes" on public.watch_room_members for delete to authenticated
  using (exists (select 1 from public.watch_rooms r where r.id = room_id and r.host_id = auth.uid()));

create table if not exists public.watch_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists watch_room_messages_room on public.watch_room_messages(room_id, created_at desc);
alter table public.watch_room_messages enable row level security;
grant select on public.watch_room_messages to authenticated;
grant insert (room_id, user_id, body) on public.watch_room_messages to authenticated;
create policy "members read" on public.watch_room_messages for select to authenticated using (public.is_room_member(room_id));
create policy "members chat" on public.watch_room_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user() and public.is_room_member(room_id)
              and exists (select 1 from public.watch_rooms r where r.id = room_id and r.closed_at is null));

-- Flood guard: at most 8 messages per person per 10 seconds.
create or replace function public.watch_room_messages_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.watch_room_messages m where m.user_id = new.user_id and m.created_at > now() - interval '10 seconds') >= 8 then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists watch_room_messages_guard on public.watch_room_messages;
create trigger watch_room_messages_guard before insert on public.watch_room_messages for each row execute function public.watch_room_messages_guard();

-- Room state with its age computed by the database clock, so web-server and database clock differences never skew playback sync.
-- SECURITY INVOKER: RLS still decides who can read the room.
create or replace function public.room_state(room uuid)
returns table (host_id uuid, invite_code text, episode_id uuid, position_seconds integer, is_playing boolean, closed_at timestamptz, age_ms bigint)
language sql stable set search_path = '' as $$
  select r.host_id, r.invite_code, r.episode_id, r.position_seconds, r.is_playing, r.closed_at,
         (extract(epoch from (now() - r.state_updated_at)) * 1000)::bigint
  from public.watch_rooms r where r.id = room;
$$;
revoke all on function public.room_state(uuid) from public, anon;
grant execute on function public.room_state(uuid) to authenticated;
