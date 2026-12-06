-- Part 2 of 3 — run after Part 1. Continue Watching, built from watch_progress.
-- An anime is finished when every published episode is watched; a RELEASING anime never counts as finished.

create or replace view public.my_continue_watching as
with prog as (
  select s.anime_id,
         count(*) filter (where wp.completed) as watched_episodes,
         max(wp.updated_at) as last_at
  from public.watch_progress wp
  join public.episodes e on e.id = wp.episode_id and e.is_published
  join public.seasons s on s.id = e.season_id
  where wp.user_id = auth.uid()
  group by s.anime_id
),
total as (
  select s.anime_id, count(*) as published_episodes
  from public.episodes e
  join public.seasons s on s.id = e.season_id
  where e.is_published
  group by s.anime_id
)
select a.id, a.slug, a.title, a.poster_url, a.format, a.status,
       a.episode_count, p.watched_episodes, t.published_episodes, p.last_at
from prog p
join total t on t.anime_id = p.anime_id
join public.anime a on a.id = p.anime_id
where a.archived_at is null
  and (p.watched_episodes < t.published_episodes or a.status = 'RELEASING')
order by p.last_at desc;

grant select on public.my_continue_watching to authenticated;

-- VERIFY (expect: no error, 0 or more rows for the calling user)
-- select count(*) from public.my_continue_watching;
