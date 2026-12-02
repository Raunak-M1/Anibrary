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
