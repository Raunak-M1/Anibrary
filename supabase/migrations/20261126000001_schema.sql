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
