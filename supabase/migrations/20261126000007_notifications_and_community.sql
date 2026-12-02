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
