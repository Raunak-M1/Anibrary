-- Part 2 of 5 — run after Part 1. Post ratings 1-10 and the profile APR.

create table if not exists public.post_ratings (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  score smallint not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_ratings_post on public.post_ratings(post_id);
create index if not exists post_ratings_user on public.post_ratings(user_id);

drop trigger if exists post_ratings_updated on public.post_ratings;
create trigger post_ratings_updated before update on public.post_ratings
  for each row execute function public.set_updated_at();

alter table public.post_ratings enable row level security;
revoke all on table public.post_ratings from anon, authenticated;
grant select on public.post_ratings to anon, authenticated;
grant insert (post_id, user_id, score) on public.post_ratings to authenticated;
grant update (score) on public.post_ratings to authenticated;
grant delete on public.post_ratings to authenticated;

-- Ratings on a removed post stay hidden, exactly like the post itself.
drop policy if exists "read" on public.post_ratings;
create policy "read" on public.post_ratings for select using (
  exists (select 1 from public.community_posts p
          where p.id = post_id and p.hidden_at is null and p.deleted_at is null)
);

-- One rating per member per post, editable, never on your own post.
drop policy if exists "rate" on public.post_ratings;
create policy "rate" on public.post_ratings for insert to authenticated with check (
  user_id = auth.uid() and public.is_active_user()
  and exists (select 1 from public.community_posts p
              where p.id = post_id and p.author_id <> auth.uid()
                and p.hidden_at is null and p.deleted_at is null)
);
drop policy if exists "edit own" on public.post_ratings;
create policy "edit own" on public.post_ratings for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "delete own" on public.post_ratings;
create policy "delete own" on public.post_ratings for delete to authenticated
  using (user_id = auth.uid());

-- Per-post average, for the post page.
create or replace view public.post_rating_summary
with (security_invoker = true) as
  select p.id as post_id,
         round(avg(r.score)::numeric, 1) as average,
         count(r.*)::integer as rating_count
  from public.community_posts p
  left join public.post_ratings r on r.post_id = p.id
  where p.hidden_at is null and p.deleted_at is null
  group by p.id;
grant select on public.post_rating_summary to anon, authenticated;

-- APR: the average rating this member's posts received. Count is exposed so one
-- rating is never shown as a trustworthy average.
create or replace view public.profile_apr
with (security_invoker = true) as
  select pr.id as user_id,
         round(avg(r.score)::numeric, 1) as apr,
         count(r.*)::integer as rating_count,
         count(distinct r.post_id)::integer as rated_posts
  from public.profiles pr
  join public.community_posts p
    on p.author_id = pr.id and p.hidden_at is null and p.deleted_at is null
  join public.post_ratings r on r.post_id = p.id
  group by pr.id;
grant select on public.profile_apr to anon, authenticated;

-- VERIFY (expect: no error)
-- select count(*) from public.post_rating_summary;
-- select * from public.profile_apr limit 5;
