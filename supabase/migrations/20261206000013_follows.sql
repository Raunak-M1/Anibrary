-- Part 1 of 5 — run first. Follow system, follow counts and the 'follow' notification type.

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following on public.follows(following_id, created_at desc);
create index if not exists follows_follower on public.follows(follower_id, created_at desc);

alter table public.follows enable row level security;
revoke all on table public.follows from anon, authenticated;
grant select on public.follows to anon, authenticated;

-- A follow is only visible when the followed profile is visible, so blocked or private members disappear.
drop policy if exists "read" on public.follows;
create policy "read" on public.follows for select
  using (public.can_view_profile(following_id) and public.can_view_profile(follower_id));

-- Writes go only through the function below, so the rate limit and the notification cannot be skipped.
create table if not exists public.follow_events (
  id bigserial primary key,
  follower_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists follow_events_recent on public.follow_events(follower_id, created_at desc);
alter table public.follow_events enable row level security;
revoke all on table public.follow_events from anon, authenticated;

-- Follow or unfollow. Idempotent, self-follow impossible, 60 actions an hour.
create or replace function public.set_follow(target uuid, want boolean)
returns table (following boolean, followers integer)
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null or not public.is_active_user() then raise exception 'login_required'; end if;
  if target = me then raise exception 'self_follow'; end if;
  if not exists (select 1 from public.profiles p where p.id = target and p.status = 'active') then
    raise exception 'no_such_member';
  end if;
  if not public.can_view_profile(target) then raise exception 'no_such_member'; end if;

  select count(*) into n from public.follow_events e
   where e.follower_id = me and e.created_at > now() - interval '1 hour';
  if n >= 60 then raise exception 'rate_limited'; end if;

  if want then
    insert into public.follows(follower_id, following_id) values (me, target) on conflict do nothing;
  else
    delete from public.follows f where f.follower_id = me and f.following_id = target;
  end if;
  insert into public.follow_events(follower_id) values (me);

  return query
    select exists (select 1 from public.follows f where f.follower_id = me and f.following_id = target),
           (select count(*)::integer from public.follows f where f.following_id = target);
end $$;
revoke all on function public.set_follow(uuid, boolean) from public, anon;
grant execute on function public.set_follow(uuid, boolean) to authenticated;

-- Public counts. security_invoker keeps the follows policy in force.
create or replace view public.profile_follow_counts
with (security_invoker = true) as
  select p.id as user_id,
         (select count(*) from public.follows f where f.following_id = p.id) as followers,
         (select count(*) from public.follows f where f.follower_id = p.id) as following
  from public.profiles p
  where p.status <> 'banned';
grant select on public.profile_follow_counts to anon, authenticated;

-- The 'follow' notification type and its own switch.
alter table public.user_preferences add column if not exists notify_follows boolean not null default true;

do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'public' and rel.relname = 'notifications'
      and con.contype = 'c' and pg_get_constraintdef(con.oid) ilike '%type%'
  loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
  alter table public.notifications
    add constraint notifications_type_check
    check (type in ('reply','mention','support','reminder','announcement','security','episode','follow'));
end $$;

-- VERIFY (expect: follows exists with RLS, and set_follow is present)
-- select tablename, rowsecurity from pg_tables where schemaname='public' and tablename='follows';
-- select proname from pg_proc where proname = 'set_follow';
