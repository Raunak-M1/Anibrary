-- Avatar column lock and visibility-aware recent activity under real grants + RLS.
\set ON_ERROR_STOP on
\set QUIET on
begin;

insert into auth.users(id,email) values
  ('11111111-1111-1111-1111-111111111111','a@example.test'),('22222222-2222-2222-2222-222222222222','b@example.test'),
  ('33333333-3333-3333-3333-333333333333','c@example.test'),('44444444-4444-4444-4444-444444444444','d@example.test');
insert into public.profiles(id,username,display_name,profile_visibility,activity_visibility,status) values
  ('11111111-1111-1111-1111-111111111111','alice','Alice','public','public','active'),
  ('22222222-2222-2222-2222-222222222222','bob','Bob','public','private','active'),
  ('33333333-3333-3333-3333-333333333333','carol','Carol','public','public','banned'),
  ('44444444-4444-4444-4444-444444444444','dave','Dave','public','members','active');
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000007','demo-p3','Demo P3',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000007','aaaaaaaa-0000-0000-0000-000000000007',1);
insert into public.episodes(id,season_id,number,is_published) values
  ('dddddddd-0000-0000-0000-000000000071','bbbbbbbb-0000-0000-0000-000000000007',1,true),
  ('dddddddd-0000-0000-0000-000000000072','bbbbbbbb-0000-0000-0000-000000000007',2,false);
insert into public.watch_progress(user_id,episode_id,position_seconds,completed) select u,e,100,false
  from (values ('11111111-1111-1111-1111-111111111111'::uuid),('22222222-2222-2222-2222-222222222222'),('33333333-3333-3333-3333-333333333333'),('44444444-4444-4444-4444-444444444444')) a(u),
       (values ('dddddddd-0000-0000-0000-000000000071'::uuid),('dddddddd-0000-0000-0000-000000000072')) b(e);

create function pg_temp.expect_rows(sql text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin execute 'select count(*) from (' || sql || ') q' into n;
  if n <> expected then raise exception 'FAIL  % — expected % rows, got %', label, expected, n; end if;
  raise notice 'PASS  %', label; end $$;
create function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin begin execute sql; exception when others then raise notice 'PASS  %  (%)', label, sqlerrm; return; end;
  raise exception 'FAIL  % — statement unexpectedly succeeded', label; end $$;
create function pg_temp.expect_ok(sql text, label text) returns void language plpgsql as $$
begin execute sql; raise notice 'PASS  %', label; end $$;
create function pg_temp.expect_eq(actual text, expected text, label text) returns void language plpgsql as $$
begin if actual is distinct from expected then raise exception 'FAIL  % — expected %, got %', label, expected, actual; end if; raise notice 'PASS  %', label; end $$;



-- ── avatar_url is server-only ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_fail($$update public.profiles set avatar_url = 'https://evil.example/x.png' where id='11111111-1111-1111-1111-111111111111'$$, 'users cannot set avatar_url themselves');
select pg_temp.expect_ok($$update public.profiles set display_name = 'Alice B' where id='11111111-1111-1111-1111-111111111111'$$, 'users can still edit other profile columns');
select pg_temp.expect_ok($$update public.profiles set activity_visibility = 'members' where id='11111111-1111-1111-1111-111111111111'$$, 'users can change who sees their activity');
update public.profiles set activity_visibility = 'public' where id='11111111-1111-1111-1111-111111111111';
reset role;
update public.profiles set avatar_url = 'https://x.supabase.co/storage/v1/object/public/avatars/1/a.webp' where id='11111111-1111-1111-1111-111111111111';
select pg_temp.expect_eq((select avatar_url from public.profiles where id='11111111-1111-1111-1111-111111111111'), 'https://x.supabase.co/storage/v1/object/public/avatars/1/a.webp', 'the server (service role) can set avatar_url');

-- ── recent activity: guest ──
select set_config('request.jwt.claim.sub','',true); -- earlier blocks set a user id; a guest has none
set local role anon;
select pg_temp.expect_rows($$select * from public.profile_recent_activity('11111111-1111-1111-1111-111111111111')$$, 1, 'guest sees alice''s public activity (unpublished episode excluded)');
select pg_temp.expect_rows($$select * from public.profile_recent_activity('22222222-2222-2222-2222-222222222222')$$, 0, 'guest cannot see bob''s private activity');
select pg_temp.expect_rows($$select * from public.profile_recent_activity('44444444-4444-4444-4444-444444444444')$$, 0, 'guest cannot see members-only activity');
select pg_temp.expect_rows($$select * from public.profile_recent_activity('33333333-3333-3333-3333-333333333333')$$, 0, 'a banned user''s activity is hidden');
select pg_temp.expect_eq((select public.can_view_activity('22222222-2222-2222-2222-222222222222')::text), 'false', 'can_view_activity: private is false for guests');
reset role;

-- ── recent activity: signed-in ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_rows($$select * from public.profile_recent_activity('44444444-4444-4444-4444-444444444444')$$, 1, 'a member sees members-only activity');
select pg_temp.expect_rows($$select * from public.profile_recent_activity('22222222-2222-2222-2222-222222222222')$$, 0, 'a member cannot see private activity');
select pg_temp.expect_rows($$select * from public.profile_recent_activity('11111111-1111-1111-1111-111111111111')$$, 1, 'you always see your own activity');
select pg_temp.expect_eq((select anime_slug || ':' || episode_number::text from public.profile_recent_activity('11111111-1111-1111-1111-111111111111')), 'demo-p3:1.0', 'row carries slug and episode number');
reset role;
set local role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',true);
select pg_temp.expect_rows($$select * from public.profile_recent_activity('22222222-2222-2222-2222-222222222222')$$, 1, 'bob sees his own private activity');
select pg_temp.expect_rows($$select * from public.profile_recent_activity('22222222-2222-2222-2222-222222222222', 0)$$, 1, 'row limit is clamped to at least 1');
reset role;

rollback;
\echo ALL AVATAR AND ACTIVITY CHECKS PASSED
