-- Community, support, requests, reminders and leaderboard behaviour against real grants + RLS.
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
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000001','demo-x','Demo X',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',1);
insert into public.episodes(id,season_id,number,is_published) select gen_random_uuid(),'bbbbbbbb-0000-0000-0000-000000000001',g,true from generate_series(1,5) g;
-- progress: alice 3 complete + 1 incomplete, bob 5, carol 5, dave 2
insert into public.watch_progress(user_id,episode_id,position_seconds,completed) select '11111111-1111-1111-1111-111111111111',id,100,(number<=3) from public.episodes where season_id='bbbbbbbb-0000-0000-0000-000000000001' and number<=4;
insert into public.watch_progress(user_id,episode_id,position_seconds,completed) select '22222222-2222-2222-2222-222222222222',id,100,true from public.episodes where season_id='bbbbbbbb-0000-0000-0000-000000000001';
insert into public.watch_progress(user_id,episode_id,position_seconds,completed) select '33333333-3333-3333-3333-333333333333',id,100,true from public.episodes where season_id='bbbbbbbb-0000-0000-0000-000000000001';
insert into public.watch_progress(user_id,episode_id,position_seconds,completed) select '44444444-4444-4444-4444-444444444444',id,100,true from public.episodes where season_id='bbbbbbbb-0000-0000-0000-000000000001' and number<=2;
insert into public.community_posts(id,author_id,title,body) values
  ('cccccccc-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','First post','hello'),
  ('cccccccc-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','Hidden post','x');
update public.community_posts set hidden_at = now() where id='cccccccc-0000-0000-0000-000000000002';
insert into public.community_posts(id,author_id,title,body,is_locked) values ('cccccccc-0000-0000-0000-000000000003','44444444-4444-4444-4444-444444444444','Locked thread','x',true);
insert into public.support_tickets(id,user_id,category,subject) values ('eeeeeeee-0000-0000-0000-000000000002','22222222-2222-2222-2222-222222222222','bug','Bob ticket');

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

-- ── leaderboard (guest) ──
set local role anon;
reset role;
set local role anon;
select pg_temp.expect_eq((select string_agg(username, ',' order by username) from public.leaderboard(25) where score > 0), 'alice', 'leaderboard: only active public member with activity listed (private/banned/suspended hidden)');
select pg_temp.expect_eq((select episodes::text || '/' || posts::text || '/' || score::text from public.leaderboard(25) where username='alice'), '3/1/8', 'leaderboard: 3 completed eps + 1 visible post*5 = 8 (hidden post and incomplete episode not counted)');
select pg_temp.expect_rows($$select * from public.leaderboard(1)$$, 1, 'leaderboard: row limit honoured');
select pg_temp.expect_fail($$select count(*) from public.owner_accounts$$, 'anon: owner_accounts unreachable');
reset role;

-- ── community reads as guest ──
set local role anon;
select pg_temp.expect_rows($$select id from public.community_posts$$, 2, 'guest reads visible posts (hidden post excluded; private-author posts follow can_view_profile)');
select pg_temp.expect_rows($$select id from public.community_posts where id='cccccccc-0000-0000-0000-000000000002'$$, 0, 'guest cannot read a hidden post');
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body) values ('11111111-1111-1111-1111-111111111111','Spoof','x')$$, 'guest cannot post');
reset role;

-- ── signed-in alice ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_ok($$insert into public.community_posts(author_id,title,body) values ('11111111-1111-1111-1111-111111111111','Mine','body')$$, 'alice can post as herself');
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body) values ('22222222-2222-2222-2222-222222222222','Impersonate','x')$$, 'alice cannot post as bob');
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body,is_pinned) values ('11111111-1111-1111-1111-111111111111','Pinned','x',true)$$, 'alice cannot self-pin');
select pg_temp.expect_fail($$update public.community_posts set is_locked = true where id='cccccccc-0000-0000-0000-000000000001'$$, 'alice cannot lock (column not granted)');
select pg_temp.expect_fail($$insert into public.post_comments(post_id,author_id,body) values ('cccccccc-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','x')$$, 'cannot comment on a locked thread');
select pg_temp.expect_ok($$insert into public.post_comments(post_id,author_id,body) values ('cccccccc-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','nice')$$, 'alice can comment on an open thread');
select pg_temp.expect_ok($$insert into public.post_reactions(post_id,user_id,kind) values ('cccccccc-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','like')$$, 'alice can react');
select pg_temp.expect_fail($$insert into public.post_reactions(post_id,user_id,kind) values ('cccccccc-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','love')$$, 'alice cannot react as bob');
select pg_temp.expect_ok($$insert into public.user_reports(reporter_id,target_type,target_id,reason) values ('11111111-1111-1111-1111-111111111111','post','cccccccc-0000-0000-0000-000000000003','spam')$$, 'alice can report a post');
select pg_temp.expect_fail($$insert into public.user_reports(reporter_id,target_type,target_id,reason) values ('11111111-1111-1111-1111-111111111111','post','cccccccc-0000-0000-0000-000000000003','again')$$, 'duplicate report blocked (unique)');
select pg_temp.expect_rows($$select id from public.user_reports$$, 1, 'alice sees only her own reports');

-- support: own tickets only, never impersonate staff
select pg_temp.expect_rows($$select id from public.support_tickets$$, 0, 'alice cannot see bob''s ticket');
select pg_temp.expect_ok($$insert into public.support_tickets(user_id,category,subject) values ('11111111-1111-1111-1111-111111111111','bug','My bug')$$, 'alice opens a ticket');
select pg_temp.expect_fail($$insert into public.support_messages(ticket_id,author_id,body,from_staff) select id,'11111111-1111-1111-1111-111111111111','I am staff',true from public.support_tickets$$, 'user cannot post a staff-flagged message');
select pg_temp.expect_fail($$insert into public.support_messages(ticket_id,author_id,body) values ('eeeeeeee-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','hijack')$$, 'cannot reply on bob''s ticket');
select pg_temp.expect_ok($$insert into public.support_messages(ticket_id,author_id,body) select id,'11111111-1111-1111-1111-111111111111','details' from public.support_tickets$$, 'alice replies on her ticket');

-- requests: duplicate detection column is readable, other columns stay private
select pg_temp.expect_ok($$insert into public.anime_requests(user_id,title) values ('11111111-1111-1111-1111-111111111111','Cowboy Bebop!')$$, 'alice files a request');
select pg_temp.expect_rows($$select id from public.anime_requests where title_key = 'cowboybebop'$$, 1, 'duplicate lookup via title_key works (normalised)');
select pg_temp.expect_fail($$select user_id from public.anime_requests$$, 'request author id is not readable');
select pg_temp.expect_fail($$insert into public.anime_requests(user_id,title,status) values ('11111111-1111-1111-1111-111111111111','Sneaky','approved')$$, 'cannot self-approve a request');
reset role;

-- ── suspended dave: reads ok, writes blocked ──
set local role authenticated; select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444',true);
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body) values ('44444444-4444-4444-4444-444444444444','Suspended post','x')$$, 'suspended user cannot post');
select pg_temp.expect_fail($$insert into public.anime_requests(user_id,title) values ('44444444-4444-4444-4444-444444444444','Nope')$$, 'suspended user cannot request');
reset role;

-- ── notifications: users cannot create them (only the server does) ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_fail($$insert into public.notifications(user_id,type,title) values ('22222222-2222-2222-2222-222222222222','reply','spam')$$, 'users cannot insert notifications for others');
select pg_temp.expect_fail($$insert into public.notifications(user_id,type,title) values ('11111111-1111-1111-1111-111111111111','reply','self')$$, 'users cannot insert notifications at all');
reset role;

-- settings defaults seeded by migration 3 are public and bounded
set local role anon;
select pg_temp.expect_rows($$select key from public.site_settings where key in ('seo','appearance','incident')$$, 3, 'migration 3 seeds public settings rows');
reset role;

rollback;
\echo ALL CONTENT CHECKS PASSED
