-- Verifies the exact column lists and write patterns used by src/lib/player/data.ts and the
-- /api/player/* routes against the real column-level grants + RLS. Run after migrations + stub.
\set ON_ERROR_STOP on
\set QUIET on
begin;

insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','a@example.test');
insert into public.profiles(id,username,display_name) values ('11111111-1111-1111-1111-111111111111','alice','Alice');
insert into public.languages(code,label,sort_order,enabled) values ('ja','Japanese',1,true),('hi','Hindi',2,true),('xx','Disabled',9,false);
insert into public.video_servers(id,label,sort_order) values ('dddddddd-0000-0000-0000-000000000001','HD-1',1);
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000001','demo-x','Demo X',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',1);
insert into public.episodes(id,season_id,number,is_published,duration_seconds) values ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001',1,true,1400);
insert into public.video_sources(id,episode_id,server_id,url,provider_type,qualities,authorization_note) values
  ('eeeeeeee-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','https://cdn.example.test/a.m3u8','hls','{360,720}','demo');
insert into public.audio_tracks(source_id,language_id,kind,is_default) select 'eeeeeeee-0000-0000-0000-000000000001', id, case code when 'ja' then 'sub' when 'hi' then 'dub' else 'dub' end, code='ja' from public.languages;
insert into public.subtitle_tracks(source_id,language_id,file_url,format) select 'eeeeeeee-0000-0000-0000-000000000001', id, 'https://cdn.example.test/'||code||'.vtt','vtt' from public.languages where code in ('hi','xx');

create function pg_temp.expect_rows(sql text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin execute 'select count(*) from (' || sql || ') q' into n;
  if n <> expected then raise exception 'FAIL  % — expected % rows, got %', label, expected, n; end if;
  raise notice 'PASS  %', label; end $$;
create function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin begin execute sql; exception when others then raise notice 'PASS  %  (%)', label, sqlerrm; return; end;
  raise exception 'FAIL  % — statement unexpectedly succeeded', label; end $$;

-- ── anonymous visitor: the exact queries getEpisodePlayback() issues ──
set local role anon;
select pg_temp.expect_rows($$select id,number,title,duration_seconds,season_id,intro_start,intro_end,outro_start,outro_end from public.episodes where id='cccccccc-0000-0000-0000-000000000001'$$,1,'anon: episode columns readable');
select pg_temp.expect_rows($$select s.id,s.number,s.title,e.duration_seconds,e.season_id from public.seasons s join public.episodes e on e.season_id=s.id$$,1,'anon: seasons/episodes join');
select pg_temp.expect_rows($$select id,slug,title,description,format,status,release_year,is_demo from public.anime$$,1,'anon: anime columns readable');
select pg_temp.expect_rows($$select id,server_id,url,provider_type,enabled,priority,qualities,display_label,intro_start,intro_end,outro_start,outro_end from public.video_sources where episode_id='cccccccc-0000-0000-0000-000000000001'$$,1,'anon: SOURCE_COLS readable');
select pg_temp.expect_rows($$select language_id,kind,label,is_default from public.audio_tracks$$,2,'anon: audio tracks hide disabled languages (ja + hi only)');
select pg_temp.expect_rows($$select language_id,label,file_url,format,is_default from public.subtitle_tracks$$,1,'anon: subtitle tracks hide disabled languages');
select pg_temp.expect_rows($$select id,label,sort_order from public.video_servers$$,1,'anon: servers columns readable');
select pg_temp.expect_rows($$select id,code,label,sort_order from public.languages$$,2,'anon: only enabled languages listed');
select pg_temp.expect_fail($$select notes from public.video_sources$$,'anon: still cannot read internal notes');
select pg_temp.expect_fail($$select * from public.video_sources$$,'anon: select * on video_sources is rejected (explicit columns required)');
reset role;

-- ── signed-in user: preferences, progress, reports ──
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into public.user_preferences(user_id,last_server_id,last_audio_language_id,last_audio_kind)
  values (auth.uid(),'dddddddd-0000-0000-0000-000000000001',(select id from public.languages where code='hi'),'dub')
  on conflict (user_id) do update set last_server_id=excluded.last_server_id, last_audio_language_id=excluded.last_audio_language_id, last_audio_kind=excluded.last_audio_kind;
insert into public.user_preferences(user_id,auto_next,playback_speed) values (auth.uid(),false,1.25)
  on conflict (user_id) do update set auto_next=excluded.auto_next, playback_speed=excluded.playback_speed;
select pg_temp.expect_rows($$select remember_server,remember_language,last_server_id,last_audio_language_id,last_audio_kind,last_subtitle_language_id,default_audio_language_id,default_quality,auto_next,skip_intro,skip_outro,playback_speed from public.user_preferences where user_id=auth.uid() and last_audio_kind='dub' and auto_next=false and playback_speed=1.25$$,1,'user: preferences upsert + read (columns from data.ts) merge correctly');

insert into public.watch_progress(user_id,episode_id,position_seconds,duration_seconds,completed,updated_at) values (auth.uid(),'cccccccc-0000-0000-0000-000000000001',1300,1400,true,now())
  on conflict (user_id,episode_id) do update set position_seconds=excluded.position_seconds, duration_seconds=excluded.duration_seconds, completed=excluded.completed, updated_at=excluded.updated_at;
-- re-watching early part: route omits `completed`, so it must stay true
insert into public.watch_progress(user_id,episode_id,position_seconds,duration_seconds,updated_at) values (auth.uid(),'cccccccc-0000-0000-0000-000000000001',60,1400,now())
  on conflict (user_id,episode_id) do update set position_seconds=excluded.position_seconds, duration_seconds=excluded.duration_seconds, updated_at=excluded.updated_at;
select pg_temp.expect_rows($$select 1 from public.watch_progress where position_seconds=60 and completed$$,1,'user: progress upsert updates position but never un-watches');
select pg_temp.expect_fail($$insert into public.watch_progress(user_id,episode_id,position_seconds,duration_seconds) values (auth.uid(),'cccccccc-0000-0000-0000-000000000001',-5,1400)$$,'user: negative position rejected by constraint');

insert into public.user_reports(reporter_id,target_type,target_id,reason) values (auth.uid(),'source','eeeeeeee-0000-0000-0000-000000000001','no audio');
select pg_temp.expect_fail($$insert into public.user_reports(reporter_id,target_type,target_id,reason) values (auth.uid(),'source','eeeeeeee-0000-0000-0000-000000000001','again')$$,'user: duplicate report is a unique violation (route maps 23505 → friendly message)');
reset role;

rollback;
\echo ALL PLAYER QUERY CHECKS PASSED
