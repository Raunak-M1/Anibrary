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
