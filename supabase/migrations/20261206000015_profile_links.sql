-- Part 3 of 5 — run after Part 2. "Also find me" links. One link per platform, https only,
-- and the domain must belong to that platform. A generic website and WhatsApp are not allowed.

create table if not exists public.profile_links (
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in
    ('instagram','youtube','discord','telegram','x','reddit','facebook','twitch','anilist','myanimelist')),
  url text not null check (url ~ '^https://' and char_length(url) <= 300),
  position smallint not null default 0 check (position between 0 and 20),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, platform)
);
create index if not exists profile_links_user on public.profile_links(user_id, position);

-- The host must match the platform. The app checks this too; the database is the last word.
create or replace function public.profile_links_guard() returns trigger
language plpgsql set search_path = '' as $$
declare host text;
begin
  host := lower(substring(new.url from '^https://([^/?#]+)'));
  host := regexp_replace(host, '^www\.', '');
  if host is null or host = '' then raise exception 'bad_url'; end if;
  if not (
    (new.platform = 'instagram'  and host in ('instagram.com','instagr.am')) or
    (new.platform = 'youtube'    and host in ('youtube.com','youtu.be','m.youtube.com')) or
    (new.platform = 'discord'    and host in ('discord.gg','discord.com')) or
    (new.platform = 'telegram'   and host in ('t.me','telegram.me')) or
    (new.platform = 'x'          and host in ('x.com','twitter.com')) or
    (new.platform = 'reddit'     and host in ('reddit.com','old.reddit.com')) or
    (new.platform = 'facebook'   and host in ('facebook.com','fb.com','m.facebook.com')) or
    (new.platform = 'twitch'     and host in ('twitch.tv','m.twitch.tv')) or
    (new.platform = 'anilist'    and host = 'anilist.co') or
    (new.platform = 'myanimelist' and host = 'myanimelist.net')
  ) then
    raise exception 'wrong_domain';
  end if;
  if (select count(*) from public.profile_links l where l.user_id = new.user_id) > 10 then
    raise exception 'too_many_links';
  end if;
  return new;
end $$;
drop trigger if exists profile_links_guard on public.profile_links;
create trigger profile_links_guard before insert or update on public.profile_links
  for each row execute function public.profile_links_guard();

alter table public.profile_links enable row level security;
revoke all on table public.profile_links from anon, authenticated;
grant select on public.profile_links to anon, authenticated;
grant insert (user_id, platform, url, position, hidden) on public.profile_links to authenticated;
grant update (url, position, hidden) on public.profile_links to authenticated;
grant delete on public.profile_links to authenticated;

drop policy if exists "read" on public.profile_links;
create policy "read" on public.profile_links for select
  using (not hidden and public.can_view_profile(user_id));
drop policy if exists "read own" on public.profile_links;
create policy "read own" on public.profile_links for select to authenticated
  using (user_id = auth.uid());
drop policy if exists "write own" on public.profile_links;
create policy "write own" on public.profile_links for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists "update own" on public.profile_links;
create policy "update own" on public.profile_links for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own" on public.profile_links;
create policy "delete own" on public.profile_links for delete to authenticated
  using (user_id = auth.uid());

-- VERIFY (expect: rejected with wrong_domain)
-- insert into public.profile_links(user_id, platform, url)
--   select id, 'instagram', 'https://evil.example/x' from public.profiles limit 1;
