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
