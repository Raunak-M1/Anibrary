-- Part 4 of 5 — run after Part 3. Profile banners: private moderation queue, Owner approval,
-- default gradient when there is none. Members never write the banner column.

alter table public.profiles add column if not exists banner_url text
  check (banner_url is null or banner_url ~ '^https://');

grant select (banner_url) on public.profiles to anon, authenticated;
revoke update (banner_url) on public.profiles from authenticated;

-- Keep my_profile exactly as it is and append banner_url at the end,
-- because Postgres refuses to reorder or rename columns of an existing view.
do $$
declare def text;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'my_profile' and column_name = 'banner_url'
  ) then
    def := pg_get_viewdef('public.my_profile'::regclass, true);
    def := regexp_replace(def, ';\s*$', '');
    execute format(
      'create or replace view public.my_profile as select v.*, (select p.banner_url from public.profiles p where p.id = v.id) as banner_url from (%s) v',
      def
    );
  end if;
end $$;
grant select on public.my_profile to authenticated;

create table if not exists public.profile_banner_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  path text not null,
  created_at timestamptz not null default now()
);
-- No grants and no policies: only the service role touches the queue.
alter table public.profile_banner_queue enable row level security;
revoke all on table public.profile_banner_queue from anon, authenticated;

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('banners', 'banners', true, 2097152, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 2097152,
      allowed_mime_types = array['image/png','image/jpeg','image/webp'];
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('banners-pending', 'banners-pending', false, 2097152, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = false, file_size_limit = 2097152,
      allowed_mime_types = array['image/png','image/jpeg','image/webp'];
  end if;
end $$;
-- No storage.objects policy for either bucket: the browser can read public files but never write.

-- VERIFY (expect: two bucket rows, and banner_url listed in my_profile)
-- select id, public from storage.buckets where id in ('banners','banners-pending');
-- select column_name from information_schema.columns where table_schema='public' and table_name='my_profile';
