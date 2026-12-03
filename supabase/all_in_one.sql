-- ANIBRARY: all migrations in order. Paste once into Supabase SQL Editor and press Run.
-- Safe on a NEW project. Seed (demo titles) is separate: supabase/seed.sql

-- ===== 20261126000001_schema.sql =====
-- ANIBRARY schema. Apply with `supabase db push`.
-- Owner (KEY ID) identity lives in owner_accounts and is deliberately NOT linked to auth.users.

create extension if not exists citext schema public;
create extension if not exists pg_trgm schema public;

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────────────────────── owner (KEY ID) ─────────────────────────
-- Service-role only. RLS enabled with NO policies; privileges revoked in the RLS migration.
create table public.owner_accounts (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  role text not null default 'owner' check (role = 'owner'),
  last_totp_counter bigint not null default 0,   -- replay protection for TOTP
  created_at timestamptz not null default now()
);
-- Exactly one owner row may exist.
create unique index owner_accounts_singleton on public.owner_accounts ((true));

create table public.owner_sessions (
  jti text primary key,
  owner_id uuid not null references public.owner_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  ip_hash text,
  user_agent text
);
create index owner_sessions_owner on public.owner_sessions(owner_id, expires_at desc);

-- ───────────────────────── users (Supabase Auth) ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username citext not null unique
    check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 50),
  age smallint check (age between 13 and 120),
  bio text check (char_length(bio) <= 500),
  avatar_url text check (avatar_url ~ '^https://'),
  profile_visibility text not null default 'public' check (profile_visibility in ('public','members','private')),
  watchlist_visibility text not null default 'private' check (watchlist_visibility in ('public','members','private')),
  activity_visibility text not null default 'private' check (activity_visibility in ('public','members','private')),
  status text not null default 'active' check (status in ('active','suspended','banned')),
  status_reason text,
  points integer not null default 0 check (points >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create table public.reserved_usernames (name citext primary key);
insert into public.reserved_usernames values
  ('admin'),('administrator'),('owner'),('keyid'),('key_id'),('anibrary'),('support'),('moderator'),('mod'),('staff'),('system'),('root'),('null'),('undefined');

create or replace function public.profiles_block_reserved() returns trigger
language plpgsql as $$
begin
  if exists (select 1 from public.reserved_usernames r where r.name = new.username) then
    raise exception 'username_reserved' using errcode = '23505';
  end if;
  return new;
end $$;
create trigger profiles_reserved before insert or update of username on public.profiles
  for each row execute function public.profiles_block_reserved();

-- Normal users only ever have 'user'. The Owner is NOT a row here.
create table public.user_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null default 'user' check (role = 'user')
);

-- ───────────────────────── catalogue ─────────────────────────
create table public.genres (id serial primary key, name text not null unique);
create table public.tags   (id serial primary key, name text not null unique);

create table public.anime (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null,
  title_english text,
  title_native text,
  alt_titles text[] not null default '{}',
  description text,
  poster_url text check (poster_url ~ '^https://'),
  backdrop_url text check (backdrop_url ~ '^https://'),
  format text not null default 'TV' check (format in ('TV','MOVIE','OVA','ONA','SPECIAL','TV_SHORT')),
  status text not null default 'FINISHED' check (status in ('RELEASING','FINISHED','NOT_YET_RELEASED','CANCELLED','HIATUS')),
  release_year smallint check (release_year between 1900 and 2100),
  season text check (season in ('WINTER','SPRING','SUMMER','FALL')),
  episode_count smallint check (episode_count >= 0),
  studio text,
  rating numeric(4,2) check (rating between 0 and 10),
  rating_count integer not null default 0 check (rating_count >= 0),
  anilist_id integer unique,
  is_demo boolean not null default false,       -- seed content flag
  is_featured boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index anime_title_trgm on public.anime using gin (title gin_trgm_ops);
create index anime_year on public.anime(release_year);
create index anime_status on public.anime(status) where archived_at is null;
create index anime_created on public.anime(created_at desc) where archived_at is null;
create trigger anime_updated before update on public.anime for each row execute function public.set_updated_at();

create table public.anime_genres (
  anime_id uuid not null references public.anime(id) on delete cascade,
  genre_id integer not null references public.genres(id) on delete restrict,
  primary key (anime_id, genre_id)
);
create index anime_genres_genre on public.anime_genres(genre_id);
create table public.anime_tags (
  anime_id uuid not null references public.anime(id) on delete cascade,
  tag_id integer not null references public.tags(id) on delete restrict,
  primary key (anime_id, tag_id)
);
create table public.anime_relations (
  anime_id uuid not null references public.anime(id) on delete cascade,
  related_anime_id uuid not null references public.anime(id) on delete cascade,
  relation text not null default 'RELATED' check (relation in ('SEQUEL','PREQUEL','SIDE_STORY','SPIN_OFF','ALTERNATIVE','RELATED')),
  primary key (anime_id, related_anime_id),
  check (anime_id <> related_anime_id)
);

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  anime_id uuid not null references public.anime(id) on delete cascade,
  number smallint not null check (number >= 0),   -- 0 = specials
  title text,
  unique (anime_id, number)
);

create table public.episodes (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons(id) on delete cascade,
  number numeric(6,1) not null check (number > 0),  -- allows 12.5 recaps
  title text,
  thumbnail_url text check (thumbnail_url ~ '^https://'),
  duration_seconds integer check (duration_seconds > 0),
  released_at timestamptz,
  is_published boolean not null default false,
  intro_start integer, intro_end integer,
  outro_start integer, outro_end integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season_id, number),
  -- Skip timestamps are only valid as complete, ordered, non-negative pairs.
  check ((intro_start is null) = (intro_end is null)),
  check (intro_start is null or (intro_start >= 0 and intro_end > intro_start)),
  check ((outro_start is null) = (outro_end is null)),
  check (outro_start is null or (outro_start >= 0 and outro_end > outro_start)),
  check (duration_seconds is null or intro_end is null or intro_end <= duration_seconds),
  check (duration_seconds is null or outro_end is null or outro_end <= duration_seconds)
);
create index episodes_season on public.episodes(season_id, number) where is_published;
create trigger episodes_updated before update on public.episodes for each row execute function public.set_updated_at();

-- ───────────────────────── player: servers, languages, sources ─────────────────────────
create table public.languages (
  id serial primary key,
  code text not null unique check (code ~ '^[a-z]{2,3}(-[A-Za-z]{2,4})?$'),
  label text not null,
  enabled boolean not null default true,
  sort_order integer not null default 0
);

create table public.video_servers (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (char_length(label) between 1 and 24),   -- e.g. HD-1, H-SUB, Multi-1
  name text,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  supported_formats text[] not null default '{}' check (supported_formats <@ array['hls','mp4','dash','embed']),
  created_at timestamptz not null default now()
);

-- One row per (episode, server): the explicit mapping. A server existing globally
-- implies nothing about any episode.
create table public.video_sources (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  server_id uuid not null references public.video_servers(id) on delete cascade,
  display_label text,
  url text not null check (url ~ '^https://' and char_length(url) <= 2048),
  provider_type text not null check (provider_type in ('hls','mp4','dash','embed')),
  enabled boolean not null default true,
  priority integer not null default 0,
  qualities integer[] not null default '{}' check (qualities <@ array[144,240,360,480,720,1080,1440,2160]),
  intro_start integer, intro_end integer, outro_start integer, outro_end integer,
  notes text,                                  -- internal; not granted to public roles
  authorization_note text not null,            -- who authorised distribution; required
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (episode_id, server_id),
  check ((intro_start is null) = (intro_end is null)),
  check (intro_start is null or (intro_start >= 0 and intro_end > intro_start)),
  check ((outro_start is null) = (outro_end is null)),
  check (outro_start is null or (outro_start >= 0 and outro_end > outro_start))
);
create index video_sources_episode on public.video_sources(episode_id) where enabled;
create trigger video_sources_updated before update on public.video_sources for each row execute function public.set_updated_at();

-- Audio and subtitle tracks are separate tables so one can never be mistaken for the other.
create table public.audio_tracks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.video_sources(id) on delete cascade,
  language_id integer not null references public.languages(id),
  kind text not null check (kind in ('sub','dub')),    -- sub = original audio; dub = localized audio
  label text,
  is_default boolean not null default false,
  unique (source_id, language_id, kind)
);
create table public.subtitle_tracks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.video_sources(id) on delete cascade,
  language_id integer not null references public.languages(id),
  label text,
  file_url text check (file_url ~ '^https://'),        -- null when subtitles are provided by the embed
  format text check (format in ('vtt','srt','ass')),
  is_default boolean not null default false,
  unique (source_id, language_id)
);

-- ───────────────────────── user data ─────────────────────────
create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  remember_server boolean not null default true,
  remember_language boolean not null default true,
  last_server_id uuid references public.video_servers(id) on delete set null,
  last_audio_language_id integer references public.languages(id) on delete set null,
  last_audio_kind text check (last_audio_kind in ('sub','dub')),
  last_subtitle_language_id integer references public.languages(id) on delete set null,
  default_audio_language_id integer references public.languages(id) on delete set null,
  default_subtitle_language_id integer references public.languages(id) on delete set null,
  default_quality integer check (default_quality in (144,240,360,480,720,1080,1440,2160)),
  auto_next boolean not null default true,
  skip_intro boolean not null default false,
  skip_outro boolean not null default false,
  playback_speed numeric(3,2) not null default 1.00 check (playback_speed between 0.25 and 3),
  theme text not null default 'dark' check (theme in ('dark','light','system')),
  density text not null default 'comfortable' check (density in ('comfortable','compact')),
  timezone text not null default 'UTC',
  email_notifications boolean not null default false,
  notify_episodes boolean not null default true,
  notify_community boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger user_preferences_updated before update on public.user_preferences for each row execute function public.set_updated_at();

create table public.user_watchlists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  anime_id uuid not null references public.anime(id) on delete cascade,
  status text not null check (status in ('watching','completed','planning','dropped')),
  is_favourite boolean not null default false,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, anime_id)
);
create index user_watchlists_status on public.user_watchlists(user_id, status);
create trigger user_watchlists_updated before update on public.user_watchlists for each row execute function public.set_updated_at();

create table public.watch_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  episode_id uuid not null references public.episodes(id) on delete cascade,
  position_seconds integer not null check (position_seconds >= 0),
  duration_seconds integer check (duration_seconds > 0),
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, episode_id)
);
create index watch_progress_recent on public.watch_progress(user_id, updated_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('episode','reminder','reply','mention','support','announcement','security')),
  title text not null,
  body text,
  link text check (link ~ '^/'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications(user_id, created_at desc);

create table public.airing_schedule (
  id uuid primary key default gen_random_uuid(),
  anime_id uuid not null references public.anime(id) on delete cascade,
  episode_number numeric(6,1) not null check (episode_number > 0),
  airs_at timestamptz not null,
  unique (anime_id, episode_number)
);
create index airing_schedule_time on public.airing_schedule(airs_at);

create table public.schedule_reminders (
  user_id uuid not null references public.profiles(id) on delete cascade,
  schedule_id uuid not null references public.airing_schedule(id) on delete cascade,
  primary key (user_id, schedule_id)
);

create table public.external_sync_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('anilist','myanimelist')),
  external_user_id text,
  access_token_enc text,           -- encrypted by the server before insert; no public grant
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- ───────────────────────── community ─────────────────────────
create table public.community_categories (
  id serial primary key,
  slug text not null unique,
  name text not null,
  sort_order integer not null default 0
);
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  category_id integer references public.community_categories(id) on delete set null,
  title text not null check (char_length(title) between 3 and 140),
  body text not null check (char_length(body) between 1 and 10000),
  link_url text check (link_url ~ '^https://'),
  image_url text check (image_url ~ '^https://'),
  is_pinned boolean not null default false,
  is_locked boolean not null default false,
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index community_posts_feed on public.community_posts(created_at desc) where hidden_at is null and deleted_at is null;
create trigger community_posts_updated before update on public.community_posts for each row execute function public.set_updated_at();

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.post_comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index post_comments_post on public.post_comments(post_id, created_at);

create table public.post_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('like','love','laugh','wow','sad')),
  primary key (post_id, user_id)
);

create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment','user','source','request')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 1000),
  status text not null default 'open' check (status in ('open','reviewing','actioned','dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

-- ───────────────────────── support, requests, rooms ─────────────────────────
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('account','playback','billing','bug','other')),
  subject text not null check (char_length(subject) between 3 and 140),
  status text not null default 'open' check (status in ('open','pending','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  from_staff boolean not null default false,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create table public.anime_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 200),
  title_key text generated always as (lower(regexp_replace(title, '[^A-Za-z0-9]+', '', 'g'))) stored,
  notes text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','added')),
  created_at timestamptz not null default now()
);
create index anime_requests_key on public.anime_requests(title_key);

create table public.watch_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique check (char_length(invite_code) >= 16),
  episode_id uuid references public.episodes(id) on delete set null,
  source_id uuid references public.video_sources(id) on delete set null,
  position_seconds integer not null default 0 check (position_seconds >= 0),
  is_playing boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.watch_room_members (
  room_id uuid not null references public.watch_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.news_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null default 'announcement',
  body text not null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.guides (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  body text not null,
  sort_order integer not null default 0,
  is_faq boolean not null default false,
  published boolean not null default true
);

-- ───────────────────────── site configuration ─────────────────────────
create table public.site_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,   -- only is_public rows are readable by the website
  updated_at timestamptz not null default now()
);
create table public.homepage_sections (
  key text primary key check (key in ('continue_watching','latest_episodes','trending','popular','new_on_site','recently_added','upcoming','recommended','popular_movies','seasonal','genres')),
  title text not null,
  enabled boolean not null default true,
  sort_order integer not null default 0
);
create table public.homepage_banners (
  id uuid primary key default gen_random_uuid(),
  anime_id uuid references public.anime(id) on delete cascade,
  headline text,
  image_url text check (image_url ~ '^https://'),
  enabled boolean not null default true,
  sort_order integer not null default 0
);

-- ───────────────────────── audit + login events ─────────────────────────
create table public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor text not null,                 -- 'owner:<owner_id>'
  action text not null,
  entity text,
  entity_id text,
  result text not null check (result in ('success','denied','error')),
  detail jsonb not null default '{}',  -- never contains secrets
  created_at timestamptz not null default now()
);
create index admin_audit_logs_time on public.admin_audit_logs(created_at desc);

create or replace function public.audit_log_immutable() returns trigger
language plpgsql as $$
begin raise exception 'admin_audit_logs is append-only'; end $$;
create trigger admin_audit_logs_no_update before update or delete on public.admin_audit_logs
  for each row execute function public.audit_log_immutable();
-- Row triggers do not fire on TRUNCATE, so block that separately.
create trigger admin_audit_logs_no_truncate before truncate on public.admin_audit_logs
  for each statement execute function public.audit_log_immutable();

create table public.login_events (
  id bigint generated always as identity primary key,
  subject_type text not null check (subject_type in ('owner','user')),
  subject_id text,                      -- profile id, or owner id
  identifier_hash text,                 -- sha256 of the typed identifier, never the identifier itself
  success boolean not null,
  reason text,                          -- 'bad_password','bad_mfa','locked','ok', ...
  ip_hash text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index login_events_lookup on public.login_events(subject_type, identifier_hash, created_at desc);
create index login_events_subject on public.login_events(subject_type, subject_id, created_at desc);

-- ===== 20261126000002_rls.sql =====
-- Row Level Security + privileges.
-- Strategy: deny by default. Every public table has RLS enabled and ALL privileges revoked from
-- anon/authenticated, then only what each role needs is granted back. Column-level grants hide
-- private columns (age, internal notes, tokens). Privileged writes go through the server using
-- the service role AFTER the app has verified the Owner session; the browser never holds that key.
--
-- NOTE: because of column-level grants, clients must list columns explicitly (no `select *`)
-- on: profiles, video_sources, anime_requests.

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on table public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;

-- ───────────── security-definer helpers (fixed search_path) ─────────────
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'active');
$$;

create or replace function public.can_view_profile(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target and p.status <> 'banned'
      and (p.id = auth.uid() or p.profile_visibility = 'public'
           or (p.profile_visibility = 'members' and auth.uid() is not null))
  );
$$;

create or replace function public.can_view_watchlist(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target
      and (p.id = auth.uid() or p.watchlist_visibility = 'public'
           or (p.watchlist_visibility = 'members' and auth.uid() is not null))
  );
$$;

create or replace function public.is_room_member(room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.watch_rooms r where r.id = room and r.host_id = auth.uid())
      or exists (select 1 from public.watch_room_members m where m.room_id = room and m.user_id = auth.uid());
$$;

-- Username availability: callable ONLY by the server (service role). Returns a boolean, never an email.
create or replace function public.username_available(candidate text) returns boolean
language sql stable security definer set search_path = '' as $$
  select candidate ~ '^[A-Za-z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles p where p.username = candidate::public.citext)
     and not exists (select 1 from public.reserved_usernames r where r.name = candidate::public.citext);
$$;
revoke all on function public.username_available(text) from public, anon, authenticated;
grant execute on function public.username_available(text) to service_role;
revoke all on function public.is_active_user(), public.can_view_profile(uuid), public.can_view_watchlist(uuid), public.is_room_member(uuid) from public;
grant execute on function public.is_active_user(), public.can_view_profile(uuid), public.can_view_watchlist(uuid), public.is_room_member(uuid) to anon, authenticated;

-- ───────────── public catalogue (read-only) ─────────────
grant select on public.genres, public.tags, public.anime_genres, public.anime_tags, public.anime_relations,
                public.community_categories, public.airing_schedule, public.homepage_sections to anon, authenticated;
create policy "read" on public.genres for select using (true);
create policy "read" on public.tags for select using (true);
create policy "read" on public.anime_genres for select using (true);
create policy "read" on public.anime_tags for select using (true);
create policy "read" on public.anime_relations for select using (true);
create policy "read" on public.community_categories for select using (true);
create policy "read" on public.airing_schedule for select using (true);
create policy "read" on public.homepage_sections for select using (enabled);

grant select on public.anime, public.seasons, public.episodes, public.languages, public.video_servers,
                public.audio_tracks, public.subtitle_tracks, public.homepage_banners,
                public.news_articles, public.guides to anon, authenticated;
create policy "read" on public.anime for select using (archived_at is null);
create policy "read" on public.seasons for select using (true);
create policy "read" on public.episodes for select using (is_published);
create policy "read" on public.languages for select using (enabled);
create policy "read" on public.video_servers for select using (enabled);
create policy "read" on public.homepage_banners for select using (enabled);
create policy "read" on public.news_articles for select using (published_at is not null and published_at <= now());
create policy "read" on public.guides for select using (published);

-- Sources: only enabled sources on enabled servers for published episodes. Internal columns are not granted.
grant select (id, episode_id, server_id, display_label, url, provider_type, enabled, priority, qualities,
              intro_start, intro_end, outro_start, outro_end)
  on public.video_sources to anon, authenticated;
create policy "read" on public.video_sources for select using (
  enabled
  and exists (select 1 from public.video_servers s where s.id = server_id and s.enabled)
  and exists (select 1 from public.episodes e where e.id = episode_id and e.is_published)
);
create policy "read" on public.audio_tracks for select using (
  exists (select 1 from public.video_sources v where v.id = source_id)
  and exists (select 1 from public.languages l where l.id = language_id and l.enabled)
);
create policy "read" on public.subtitle_tracks for select using (
  exists (select 1 from public.video_sources v where v.id = source_id)
  and exists (select 1 from public.languages l where l.id = language_id and l.enabled)
);

-- Only rows flagged public are visible to the website.
grant select on public.site_settings to anon, authenticated;
create policy "read" on public.site_settings for select using (is_public);

-- ───────────── profiles ─────────────
grant select (id, username, display_name, bio, avatar_url, profile_visibility, points, created_at)
  on public.profiles to anon, authenticated;
create policy "read visible" on public.profiles for select using (public.can_view_profile(id));
-- Users may change only these columns on their own row. NOT age, status, status_reason or points.
grant update (username, display_name, bio, avatar_url, profile_visibility, watchlist_visibility, activity_visibility)
  on public.profiles to authenticated;
create policy "update own" on public.profiles for update to authenticated
  using (id = auth.uid() and status = 'active') with check (id = auth.uid());

-- Full own profile (incl. age and visibility settings), without opening those columns to everyone.
create view public.my_profile as
  select id, username, display_name, age, bio, avatar_url, profile_visibility, watchlist_visibility,
         activity_visibility, status, points, created_at
  from public.profiles where id = auth.uid();
grant select on public.my_profile to authenticated;

-- user_roles: users may read their own role; nobody but the service role can write it.
grant select on public.user_roles to authenticated;
create policy "read own" on public.user_roles for select to authenticated using (user_id = auth.uid());

-- ───────────── personal data ─────────────
grant select, insert, update on public.user_preferences to authenticated;
create policy "own" on public.user_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.user_watchlists to authenticated;
create policy "read own or shared" on public.user_watchlists for select to authenticated
  using (user_id = auth.uid() or public.can_view_watchlist(user_id));
create policy "write own" on public.user_watchlists for insert to authenticated with check (user_id = auth.uid());
create policy "update own" on public.user_watchlists for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own" on public.user_watchlists for delete to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.watch_progress to authenticated;
create policy "own" on public.watch_progress for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "read own" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "mark read" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own" on public.notifications for delete to authenticated using (user_id = auth.uid());

grant select, insert, delete on public.schedule_reminders to authenticated;
create policy "own" on public.schedule_reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Sync tokens are never granted. Users see only connection status.
create view public.my_sync_connections as
  select provider, external_user_id, created_at from public.external_sync_connections where user_id = auth.uid();
grant select on public.my_sync_connections to authenticated;

-- Users can read their own security history; the table itself stays closed.
create view public.my_security_events as
  select id, success, reason, user_agent, created_at from public.login_events
  where subject_type = 'user' and subject_id = auth.uid()::text;
grant select on public.my_security_events to authenticated;

-- ───────────── community ─────────────
grant select on public.community_posts, public.post_comments, public.post_reactions to anon, authenticated;
create policy "read" on public.community_posts for select using (hidden_at is null and deleted_at is null and public.can_view_profile(author_id));
create policy "read" on public.post_comments for select using (hidden_at is null and deleted_at is null);
create policy "read" on public.post_reactions for select using (true);

grant insert on public.community_posts, public.post_comments, public.post_reactions to authenticated;
grant update (title, body, link_url, image_url, deleted_at) on public.community_posts to authenticated;
grant update (body, deleted_at) on public.post_comments to authenticated;
grant update (kind), delete on public.post_reactions to authenticated;
-- is_pinned / is_locked / hidden_at are NOT grantable to users: moderation happens via the Owner panel.
create policy "create" on public.community_posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and not is_pinned and not is_locked and hidden_at is null);
create policy "edit own" on public.community_posts for update to authenticated
  using (author_id = auth.uid() and not is_locked and hidden_at is null) with check (author_id = auth.uid());
create policy "comment" on public.post_comments for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user()
    and exists (select 1 from public.community_posts p where p.id = post_id and not p.is_locked and p.hidden_at is null and p.deleted_at is null));
create policy "edit own" on public.post_comments for update to authenticated
  using (author_id = auth.uid() and hidden_at is null) with check (author_id = auth.uid());
create policy "react" on public.post_reactions for insert to authenticated with check (user_id = auth.uid() and public.is_active_user());
create policy "change own" on public.post_reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove own" on public.post_reactions for delete to authenticated using (user_id = auth.uid());

grant select, insert on public.user_reports to authenticated;
create policy "read own" on public.user_reports for select to authenticated using (reporter_id = auth.uid());
create policy "file" on public.user_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and public.is_active_user());

-- ───────────── support / requests / rooms ─────────────
grant select, insert on public.support_tickets, public.support_messages to authenticated;
create policy "own" on public.support_tickets for select to authenticated using (user_id = auth.uid());
create policy "open" on public.support_tickets for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and public.is_active_user());
create policy "read thread" on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid()));
create policy "reply" on public.support_messages for insert to authenticated
  with check (author_id = auth.uid() and not from_staff
    and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = auth.uid() and t.status <> 'closed'));

grant select (id, title, status, created_at) on public.anime_requests to anon, authenticated;
grant insert on public.anime_requests to authenticated;
create policy "read" on public.anime_requests for select using (true);
create policy "request" on public.anime_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and public.is_active_user());

grant select, insert, update on public.watch_rooms to authenticated;
create policy "members read" on public.watch_rooms for select to authenticated using (public.is_room_member(id));
create policy "host create" on public.watch_rooms for insert to authenticated with check (host_id = auth.uid() and public.is_active_user());
create policy "host control" on public.watch_rooms for update to authenticated using (host_id = auth.uid()) with check (host_id = auth.uid());
grant select, delete on public.watch_room_members to authenticated;
create policy "members read" on public.watch_room_members for select to authenticated using (public.is_room_member(room_id));
create policy "leave" on public.watch_room_members for delete to authenticated using (user_id = auth.uid());
-- Joining requires validating the invite code, which happens server-side with the service role.

-- ───────────── closed tables (service role only; RLS on, no policies, no grants) ─────────────
-- owner_accounts, owner_sessions, admin_audit_logs, login_events, external_sync_connections,
-- reserved_usernames: unreachable from anon/authenticated by design.

-- ===== 20261126000003_leaderboard_and_settings.sql =====
-- Leaderboard computed from real activity (no stored, forgeable counters) + default public settings rows.
-- Only active users with PUBLIC profiles appear. Score components are capped so one dimension can't dominate.

create or replace function public.leaderboard(max_rows integer default 25)
returns table (username text, display_name text, episodes integer, posts integer, score integer)
language sql stable security definer set search_path = ''
as $$
  select p.username::text, p.display_name,
         least(coalesce(w.n, 0), 2000)::integer,
         least(coalesce(c.n, 0), 200)::integer,
         (least(coalesce(w.n, 0), 2000) + least(coalesce(c.n, 0), 200) * 5)::integer as score
  from public.profiles p
  left join (select user_id, count(*) n from public.watch_progress where completed group by user_id) w on w.user_id = p.id
  left join (select author_id, count(*) n from public.community_posts where hidden_at is null and deleted_at is null group by author_id) c on c.author_id = p.id
  where p.status = 'active' and p.profile_visibility = 'public'
  order by score desc, p.username
  limit least(greatest(coalesce(max_rows, 25), 1), 100)
$$;
revoke all on function public.leaderboard(integer) from public;
grant execute on function public.leaderboard(integer) to anon, authenticated;

insert into public.site_settings (key, value, is_public) values
  ('seo',        '{"titleSuffix":"ANIBRARY","description":"Your Anime. Your Library.","noindex":false}', true),
  ('appearance', '{"accent":"#b6ff3b"}', true),
  ('incident',   '{"active":false,"message":""}', true)
on conflict (key) do nothing;

-- Duplicate-request detection filters on the generated title_key column; expose just that column (it is derived from the public title).
grant select (title_key) on public.anime_requests to anon, authenticated;

-- ===== 20261126000004_search_alt_titles.sql =====
-- Search the alternate-titles list with the same ILIKE used for title/english/native.
-- PostgREST cannot do a partial match inside a text[] column, so keep a stored, indexed text copy.
-- array_to_string is only STABLE, so wrap it in a function declared IMMUTABLE (safe: text[] with ' ' separator has no locale/time dependence).
create or replace function public.immutable_join(text[]) returns text
  language sql immutable parallel safe
  as $$ select array_to_string($1, ' ') $$;

alter table public.anime
  add column if not exists search_alt text generated always as (public.immutable_join(alt_titles)) stored;

create index if not exists anime_search_alt_trgm on public.anime using gin (search_alt gin_trgm_ops);
create index if not exists anime_title_en_trgm on public.anime using gin (title_english gin_trgm_ops);

-- ===== 20261126000005_episode_comments_and_reminders.sql =====
-- Part 2: comments under the player, and delivery state for schedule reminders.

-- ── Episode comments (same shape and moderation fields as post_comments) ──
create table public.episode_comments (
  id uuid primary key default gen_random_uuid(),
  episode_id uuid not null references public.episodes(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.episode_comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index episode_comments_episode on public.episode_comments(episode_id, created_at desc);
alter table public.episode_comments enable row level security;

grant select on public.episode_comments to anon, authenticated;
create policy "read" on public.episode_comments for select
  using (hidden_at is null and deleted_at is null
    and exists (select 1 from public.episodes e where e.id = episode_id and e.is_published));

grant insert on public.episode_comments to authenticated;
create policy "comment" on public.episode_comments for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and hidden_at is null and deleted_at is null
    and exists (select 1 from public.episodes e where e.id = episode_id and e.is_published));

-- Soft delete goes through delete_own_content() below. A plain UPDATE of deleted_at is impossible under RLS: the new row
-- no longer satisfies the SELECT policy (deleted_at is null), so Postgres rejects it. Hiding is an Owner action (admin panel).

-- One definer function soft-deletes the caller's own post, comment or episode comment. It checks ownership itself.
create or replace function public.delete_own_content(kind text, target uuid) returns boolean
  language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  if kind = 'post' then
    update public.community_posts set deleted_at = now() where id = target and author_id = auth.uid() and deleted_at is null and hidden_at is null and not is_locked;
  elsif kind = 'comment' then
    update public.post_comments set deleted_at = now() where id = target and author_id = auth.uid() and deleted_at is null and hidden_at is null;
  elsif kind = 'episode_comment' then
    update public.episode_comments set deleted_at = now() where id = target and author_id = auth.uid() and deleted_at is null and hidden_at is null;
  else
    return false;
  end if;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.delete_own_content(text, uuid) from public, anon;
grant execute on function public.delete_own_content(text, uuid) to authenticated;

-- Comments under episodes can be reported like any other content.
alter table public.user_reports drop constraint user_reports_target_type_check;
alter table public.user_reports add constraint user_reports_target_type_check
  check (target_type in ('post','comment','episode_comment','user','source','request'));

-- ── Reminder delivery: each reminder fires once ──
alter table public.schedule_reminders add column if not exists notified_at timestamptz;
create index if not exists schedule_reminders_pending on public.schedule_reminders(schedule_id) where notified_at is null;

-- ===== 20261126000006_avatars_and_activity.sql =====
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

-- ===== 20261126000007_notifications_and_community.sql =====
-- Part 4: notification delivery, per-type preferences, post tags, trending, image moderation queue.

-- ── Notifications: de-duplication, email state, per-type switches ──
alter table public.notifications add column if not exists dedupe_key text;
alter table public.notifications add column if not exists emailed_at timestamptz;
create unique index if not exists notifications_dedupe on public.notifications(user_id, dedupe_key) where dedupe_key is not null;
create index if not exists notifications_email_pending on public.notifications(created_at) where emailed_at is null;

alter table public.user_preferences add column if not exists notify_mentions boolean not null default true;
alter table public.user_preferences add column if not exists notify_announcements boolean not null default true;

-- New episode published → notify people who are watching the anime or have it as a favourite.
-- Only episodes that are actually new (released or created in the last 3 days) notify, so back-filling a catalogue never spams.
create or replace function public.notify_new_episode() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a_id uuid; a_title text; label text;
begin
  if not new.is_published then return new; end if;
  if tg_op = 'UPDATE' and old.is_published then return new; end if;
  if coalesce(new.released_at, new.created_at) < now() - interval '3 days' then return new; end if;
  select s.anime_id, a.title into a_id, a_title
    from public.seasons s join public.anime a on a.id = s.anime_id and a.archived_at is null where s.id = new.season_id;
  if a_id is null then return new; end if;
  label := case when new.number = trunc(new.number) then trunc(new.number)::text else new.number::text end;
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select w.user_id, 'episode', left(a_title || ' · episode ' || label || ' is out', 140), 'A new episode is available to watch.', '/watch/' || new.id, 'episode:' || new.id
  from public.user_watchlists w
  join public.profiles p on p.id = w.user_id and p.status = 'active'
  left join public.user_preferences up on up.user_id = w.user_id
  where w.anime_id = a_id and (w.status = 'watching' or w.is_favourite) and coalesce(up.notify_episodes, true)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  return new;
end $$;
drop trigger if exists episodes_notify on public.episodes;
create trigger episodes_notify after insert or update of is_published on public.episodes for each row execute function public.notify_new_episode();
revoke all on function public.notify_new_episode() from public, anon, authenticated;

-- Platform announcement to every active member who has not switched announcements off. Server (service role) only.
create or replace function public.broadcast_announcement(p_title text, p_body text, p_link text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer; k text := 'announce:' || gen_random_uuid();
begin
  if p_title is null or char_length(p_title) not between 1 and 140 then raise exception 'title must be 1-140 characters'; end if;
  if p_link is not null and p_link !~ '^/' then raise exception 'link must be a site path'; end if;
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select p.id, 'announcement', p_title, left(p_body, 300), p_link, k
  from public.profiles p left join public.user_preferences up on up.user_id = p.id
  where p.status = 'active' and coalesce(up.notify_announcements, true);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.broadcast_announcement(text, text, text) from public, anon, authenticated;
grant execute on function public.broadcast_announcement(text, text, text) to service_role;

-- ── Community: tags, search index, trending ──
create table public.post_tags (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  tag text not null check (tag ~ '^[a-z0-9][a-z0-9-]{1,23}$'),
  primary key (post_id, tag)
);
create index post_tags_tag on public.post_tags(tag);
alter table public.post_tags enable row level security;
grant select on public.post_tags to anon, authenticated;
create policy "read" on public.post_tags for select using (exists (select 1 from public.community_posts p where p.id = post_id));
grant insert on public.post_tags to authenticated;
-- Counting inside the policy itself would recurse (the policy would query its own table), so use a definer helper.
create or replace function public.post_tag_count(p uuid) returns integer
language sql stable security definer set search_path = '' as $$ select count(*)::integer from public.post_tags where post_id = p $$;
revoke all on function public.post_tag_count(uuid) from public;
grant execute on function public.post_tag_count(uuid) to authenticated;
create policy "tag own post" on public.post_tags for insert to authenticated
  with check (public.is_active_user()
    and exists (select 1 from public.community_posts p where p.id = post_id and p.author_id = auth.uid() and p.deleted_at is null)
    and public.post_tag_count(post_id) < 5);

create index if not exists community_posts_title_trgm on public.community_posts using gin (title gin_trgm_ops);

-- Trending = reactions + 2×comments, divided by an age penalty. SECURITY INVOKER: hidden posts and comments stay hidden.
create or replace function public.trending_posts(page_limit integer default 20, page_offset integer default 0)
returns table (post_id uuid, score numeric)
language sql stable set search_path = '' as $$
  select p.id,
         (coalesce(r.n, 0) + 2 * coalesce(c.n, 0) + 1)::numeric / power(extract(epoch from (now() - p.created_at)) / 3600 + 2, 1.5)
  from public.community_posts p
  left join lateral (select count(*) n from public.post_reactions x where x.post_id = p.id) r on true
  left join lateral (select count(*) n from public.post_comments y where y.post_id = p.id) c on true
  where p.created_at > now() - interval '30 days'
  order by 2 desc, p.created_at desc
  limit least(greatest(page_limit, 1), 50) offset greatest(page_offset, 0);
$$;
grant execute on function public.trending_posts(integer, integer) to anon, authenticated;

-- ── Image attachments: members cannot write image columns; every image waits in a private queue for the Owner ──
revoke insert on public.community_posts from authenticated;
grant insert (author_id, category_id, title, body, link_url) on public.community_posts to authenticated;
revoke update (image_url) on public.community_posts from authenticated;

create table public.post_image_queue (
  post_id uuid primary key references public.community_posts(id) on delete cascade,
  path text not null,                                 -- object path inside the PRIVATE bucket post-images-pending
  uploaded_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.post_image_queue enable row level security;  -- no grants and no policies: only the service role can touch it

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('post-images', 'post-images', true, 1048576, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('post-images-pending', 'post-images-pending', false, 1048576, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
  end if;
end $$;

-- ===== 20261126000008_watch_rooms.sql =====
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

-- ===== 20261126000009_site_art.sql =====
-- Owner-uploaded artwork: posters, backdrops, logo, social-share image. Public read; only the server (service role, after the Owner check) writes.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('site-art', 'site-art', true, 3145728, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
  end if;
end $$;
-- No policy on storage.objects for this bucket: browsers can read public files but cannot write.
