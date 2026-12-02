-- Episode comments and reminder delivery state under real grants + RLS.
\set ON_ERROR_STOP on
\set QUIET on
begin;

insert into auth.users(id,email) values
  ('11111111-1111-1111-1111-111111111111','a@example.test'),('22222222-2222-2222-2222-222222222222','b@example.test'),
  ('33333333-3333-3333-3333-333333333333','c@example.test'),('44444444-4444-4444-4444-444444444444','d@example.test');
insert into public.profiles(id,username,display_name,profile_visibility,status) values
  ('11111111-1111-1111-1111-111111111111','alice','Alice','public','active'),
  ('22222222-2222-2222-2222-222222222222','bob','Bob','private','active'),
  ('33333333-3333-3333-3333-333333333333','carol','Carol','public','banned'),
  ('44444444-4444-4444-4444-444444444444','dave','Dave','public','suspended');
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000009','demo-p2','Demo P2',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000009','aaaaaaaa-0000-0000-0000-000000000009',1);
insert into public.episodes(id,season_id,number,is_published) values
  ('dddddddd-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000009',1,true),
  ('dddddddd-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000009',2,false);
insert into public.episode_comments(id,episode_id,author_id,body) values
  ('ffffffff-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','visible'),
  ('ffffffff-0000-0000-0000-000000000002','dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','to be hidden');
update public.episode_comments set hidden_at = now() where id='ffffffff-0000-0000-0000-000000000002';
insert into public.airing_schedule(id,anime_id,episode_number,airs_at) values ('99999999-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000009',1,now() - interval '1 hour');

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


-- ── guests ──
set local role anon;
select pg_temp.expect_rows($$select id from public.episode_comments$$, 1, 'guest reads visible comments only (hidden excluded)');
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','spoof')$$, 'guest cannot comment');
reset role;

-- ── alice (active) ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_ok($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','great episode')$$, 'alice can comment on a published episode');
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','as bob')$$, 'alice cannot comment as bob');
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','x')$$, 'cannot comment on an unpublished episode');
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','')$$, 'empty comment refused');
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body,hidden_at) values ('dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','x',now())$$, 'cannot insert a pre-hidden comment');
select pg_temp.expect_fail($$update public.episode_comments set hidden_at = now() where id='ffffffff-0000-0000-0000-000000000001'$$, 'alice cannot hide (column not granted)');
select pg_temp.expect_fail($$update public.episode_comments set body = 'edited' where id='ffffffff-0000-0000-0000-000000000001'$$, 'alice cannot edit the body (column not granted)');
select pg_temp.expect_fail($$update public.episode_comments set deleted_at = now() where id='ffffffff-0000-0000-0000-000000000001'$$, 'no direct UPDATE grant on episode comments');
select pg_temp.expect_eq((select public.delete_own_content('episode_comment','ffffffff-0000-0000-0000-000000000001')::text), 'true', 'alice soft-deletes her own episode comment through the function');
select pg_temp.expect_rows($$select id from public.episode_comments where id='ffffffff-0000-0000-0000-000000000001'$$, 0, 'a deleted comment disappears for readers');
select pg_temp.expect_eq((select public.delete_own_content('episode_comment','ffffffff-0000-0000-0000-000000000001')::text), 'false', 'deleting twice does nothing');
select pg_temp.expect_eq((select public.delete_own_content('bogus','ffffffff-0000-0000-0000-000000000001')::text), 'false', 'unknown kind is refused');
select pg_temp.expect_ok($$insert into public.user_reports(reporter_id,target_type,target_id,reason) values ('11111111-1111-1111-1111-111111111111','episode_comment','ffffffff-0000-0000-0000-000000000002','spam')$$, 'alice can report an episode comment');
-- reminders: a user may add a reminder; delivery state is set by the server
select pg_temp.expect_ok($$insert into public.schedule_reminders(user_id,schedule_id) values ('11111111-1111-1111-1111-111111111111','99999999-0000-0000-0000-000000000001')$$, 'alice sets a reminder');
select pg_temp.expect_rows($$select 1 from public.schedule_reminders where notified_at is null$$, 1, 'new reminder is pending delivery');
reset role;

-- ── bob is not commenting-restricted but carol (banned) and dave (suspended) are ──
set local role authenticated; select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',true);
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000001','33333333-3333-3333-3333-333333333333','x')$$, 'banned user cannot comment');
reset role;
set local role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',true);
select pg_temp.expect_fail($$insert into public.episode_comments(episode_id,author_id,body) values ('dddddddd-0000-0000-0000-000000000001','44444444-4444-4444-4444-444444444444','x')$$, 'suspended user cannot comment');
reset role;

-- ── ownership of the delete function ──
insert into public.community_posts(id,author_id,title,body) values ('cccccccc-0000-0000-0000-0000000000a1','11111111-1111-1111-1111-111111111111','Alice post title','b');
insert into public.post_comments(id,post_id,author_id,body) values ('cccccccc-0000-0000-0000-0000000000a2','cccccccc-0000-0000-0000-0000000000a1','11111111-1111-1111-1111-111111111111','c');
insert into public.episode_comments(id,episode_id,author_id,body) values ('ffffffff-0000-0000-0000-000000000003','dddddddd-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','alice 2');
set local role authenticated; select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',true);
select pg_temp.expect_eq((select public.delete_own_content('episode_comment','ffffffff-0000-0000-0000-000000000003')::text), 'false', 'bob cannot delete alice''s episode comment');
select pg_temp.expect_eq((select public.delete_own_content('comment','cccccccc-0000-0000-0000-0000000000a2')::text), 'false', 'bob cannot delete alice''s post comment');
select pg_temp.expect_eq((select public.delete_own_content('post','cccccccc-0000-0000-0000-0000000000a1')::text), 'false', 'bob cannot delete alice''s post');
reset role;
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_eq((select public.delete_own_content('comment','cccccccc-0000-0000-0000-0000000000a2')::text), 'true', 'alice deletes her own post comment (was broken before: RLS rejected the plain UPDATE)');
select pg_temp.expect_eq((select public.delete_own_content('post','cccccccc-0000-0000-0000-0000000000a1')::text), 'true', 'alice deletes her own post');
reset role;
set local role anon;
select pg_temp.expect_fail($$select public.delete_own_content('post','cccccccc-0000-0000-0000-0000000000a1')$$, 'guests cannot call the delete function');
reset role;

rollback;
\echo ALL EPISODE COMMENT CHECKS PASSED
