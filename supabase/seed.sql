-- DEMO SEED. Everything flagged anime.is_demo = true is invented placeholder content.
-- It contains NO video links and NO third-party artwork. Remove with:
--   delete from public.anime where is_demo;
-- The server labels below are examples; the Owner manages the real list in /admin/servers.

insert into public.languages (code, label, sort_order) values
  ('ja','Japanese',1),('hi','Hindi',2),('en','English',3),('es','Spanish',4),('pt','Portuguese',5),('ar','Arabic',6)
on conflict (code) do nothing;

insert into public.video_servers (label, name, sort_order, supported_formats) values
  ('HD-1','Primary HLS',1,'{hls}'),('HD-2','Secondary HLS',2,'{hls}'),('H-SUB','Hard-sub',3,'{hls,mp4}'),
  ('Multi-1','Multi-audio A',4,'{hls}'),('Multi-2','Multi-audio B',5,'{hls}')
on conflict (label) do nothing;

insert into public.genres (name) values
  ('Action'),('Adventure'),('Comedy'),('Drama'),('Fantasy'),('Horror'),('Mystery'),('Romance'),('Sci-Fi'),('Slice of Life'),('Sports'),('Supernatural')
on conflict (name) do nothing;

insert into public.homepage_sections (key, title, sort_order) values
  ('continue_watching','Continue Watching',1),('latest_episodes','Latest Episodes',2),('trending','Trending Anime',3),
  ('popular','Popular Anime',4),('new_on_site','New on Site',5),('recently_added','Recently Added',6),
  ('upcoming','Upcoming Anime',7),('recommended','Recommended Anime',8),('popular_movies','Popular Movies',9),
  ('seasonal','Seasonal Anime',10),('genres','Popular Genres',11)
on conflict (key) do nothing;

insert into public.community_categories (slug, name, sort_order) values
  ('general','General',1),('recommendations','Recommendations',2),('discussion','Episode Discussion',3),('feedback','Site Feedback',4)
on conflict (slug) do nothing;

insert into public.site_settings (key, value, is_public) values
  ('branding', '{"name":"ANIBRARY","tagline":"Your Anime. Your Library.","accent":"#b6ff3b"}', true),
  ('maintenance', '{"enabled":false,"message":""}', true),
  ('announcement', '{"enabled":false,"text":""}', true),
  ('player', '{"defaultQuality":null,"speeds":[0.5,0.75,1,1.25,1.5,2],"autoNext":true}', true)
on conflict (key) do nothing;

with a as (
  insert into public.anime (slug,title,description,format,status,release_year,season,episode_count,studio,rating,rating_count,is_demo,is_featured) values
   ('demo-lanternfall-academy','Demo: Lanternfall Academy','Placeholder entry. A fictional academy where students trade memories for light.','TV','RELEASING',2026,'FALL',12,'Demo Studio',8.10,1200,true,true),
   ('demo-tidewalker','Demo: Tidewalker','Placeholder entry. A fictional courier crosses a drowned continent.','TV','FINISHED',2025,'SPRING',24,'Demo Studio',7.90,3400,true,false),
   ('demo-paper-moons','Demo: Paper Moons','Placeholder entry. A fictional feature film about two rival cartographers.','MOVIE','FINISHED',2024,null,1,'Demo Studio',8.40,980,true,false),
   ('demo-static-hearts','Demo: Static Hearts','Placeholder entry. A fictional radio drama about a haunted frequency.','ONA','NOT_YET_RELEASED',2027,'WINTER',null,'Demo Studio',null,0,true,false)
  on conflict (slug) do nothing returning id, slug
), g as (
  insert into public.anime_genres (anime_id, genre_id)
  select a.id, ge.id from a join public.genres ge on ge.name = any (case a.slug
    when 'demo-lanternfall-academy' then array['Fantasy','Drama']
    when 'demo-tidewalker' then array['Adventure','Sci-Fi']
    when 'demo-paper-moons' then array['Drama','Romance']
    else array['Mystery','Horror'] end)
  returning 1
), s as (
  insert into public.seasons (anime_id, number, title) select id, 1, 'Season 1' from a where slug in ('demo-lanternfall-academy','demo-tidewalker') returning id, anime_id
)
insert into public.episodes (season_id, number, title, duration_seconds, released_at, is_published)
select s.id, n, 'Demo episode ' || n, 1440, now() - (n || ' days')::interval, true
from s cross join generate_series(1,3) n;
