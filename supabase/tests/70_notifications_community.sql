-- Part 4 database behaviour: new-episode notifications, announcements, tags, trending, image columns and queue.
\set ON_ERROR_STOP on
\set QUIET on
begin;

insert into auth.users(id,email) values
  ('11111111-1111-1111-1111-111111111111','a@example.test'),('22222222-2222-2222-2222-222222222222','b@example.test'),
  ('33333333-3333-3333-3333-333333333333','c@example.test'),('44444444-4444-4444-4444-444444444444','d@example.test'),
  ('55555555-5555-5555-5555-555555555555','e@example.test');
insert into public.profiles(id,username,display_name,status) values
  ('11111111-1111-1111-1111-111111111111','alice','Alice','active'),
  ('22222222-2222-2222-2222-222222222222','bob','Bob','active'),
  ('33333333-3333-3333-3333-333333333333','carol','Carol','active'),
  ('44444444-4444-4444-4444-444444444444','dave','Dave','active'),
  ('55555555-5555-5555-5555-555555555555','erin','Erin','banned');
insert into public.user_preferences(user_id,notify_episodes,notify_announcements) values ('44444444-4444-4444-4444-444444444444',false,false);
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000008','demo-p4','Demo P4',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000008','aaaaaaaa-0000-0000-0000-000000000008',1);
insert into public.user_watchlists(user_id,anime_id,status,is_favourite) values
  ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000008','watching',false),
  ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000008','completed',true),
  ('33333333-3333-3333-3333-333333333333','aaaaaaaa-0000-0000-0000-000000000008','planning',false),
  ('44444444-4444-4444-4444-444444444444','aaaaaaaa-0000-0000-0000-000000000008','watching',false),
  ('55555555-5555-5555-5555-555555555555','aaaaaaaa-0000-0000-0000-000000000008','watching',false);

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




-- ── new episode notifications ──
insert into public.episodes(id,season_id,number,is_published) values ('dddddddd-0000-0000-0000-000000000081','bbbbbbbb-0000-0000-0000-000000000008',1,true);
select pg_temp.expect_eq((select string_agg(u.username, ',' order by u.username) from public.notifications n join public.profiles u on u.id = n.user_id where n.type='episode'), 'alice,bob', 'watching + favourite get notified; planning, opted-out and banned do not');
select pg_temp.expect_eq((select title from public.notifications where user_id='11111111-1111-1111-1111-111111111111' and type='episode'), 'Demo P4 · episode 1 is out', 'title carries anime and episode number');
select pg_temp.expect_eq((select link from public.notifications where user_id='11111111-1111-1111-1111-111111111111' and type='episode'), '/watch/dddddddd-0000-0000-0000-000000000081', 'link points at the episode');
update public.episodes set is_published = false where id='dddddddd-0000-0000-0000-000000000081';
update public.episodes set is_published = true where id='dddddddd-0000-0000-0000-000000000081';
select pg_temp.expect_rows($$select 1 from public.notifications where type='episode'$$, 2, 're-publishing does not notify twice');
insert into public.episodes(id,season_id,number,is_published) values ('dddddddd-0000-0000-0000-000000000082','bbbbbbbb-0000-0000-0000-000000000008',2,false);
select pg_temp.expect_rows($$select 1 from public.notifications where type='episode'$$, 2, 'an unpublished episode notifies nobody');
insert into public.episodes(id,season_id,number,is_published,released_at) values ('dddddddd-0000-0000-0000-000000000083','bbbbbbbb-0000-0000-0000-000000000008',3,true, now() - interval '10 days');
select pg_temp.expect_rows($$select 1 from public.notifications where type='episode'$$, 2, 'an old episode (back-fill) notifies nobody');
insert into public.episodes(id,season_id,number,is_published) values ('dddddddd-0000-0000-0000-000000000084','bbbbbbbb-0000-0000-0000-000000000008',4.5,true);
select pg_temp.expect_eq((select title from public.notifications where user_id='11111111-1111-1111-1111-111111111111' and link like '%0084'), 'Demo P4 · episode 4.5 is out', 'fractional episode numbers keep the decimal');

-- ── announcements ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_fail($$select public.broadcast_announcement('Hi', null, null)$$, 'members cannot broadcast');
reset role;
set local role anon;
select pg_temp.expect_fail($$select public.broadcast_announcement('Hi', null, null)$$, 'guests cannot broadcast');
reset role;
set local role service_role;
select pg_temp.expect_eq((select public.broadcast_announcement('Maintenance tonight', 'Short break at 22:00', '/status')::text), '3', 'broadcast reaches active members who did not opt out (alice, bob, carol)');
select pg_temp.expect_fail($$select public.broadcast_announcement('', null, null)$$, 'empty title refused');
select pg_temp.expect_fail($$select public.broadcast_announcement('x', null, 'https://evil.example')$$, 'external link refused');
reset role;

-- ── tags ──
insert into public.community_posts(id,author_id,title,body) values
  ('cccccccc-0000-0000-0000-0000000000b1','11111111-1111-1111-1111-111111111111','Alice tagged post','x'),
  ('cccccccc-0000-0000-0000-0000000000b2','22222222-2222-2222-2222-222222222222','Bob hidden post','x');
update public.community_posts set hidden_at = now() where id='cccccccc-0000-0000-0000-0000000000b2';
insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b2','secret');
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_ok($$insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b1','one-piece')$$, 'author can tag her own post');
select pg_temp.expect_fail($$insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b2','nope')$$, 'cannot tag someone else''s post');
select pg_temp.expect_fail($$insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b1','Bad Tag!')$$, 'malformed tag refused');
select pg_temp.expect_ok($$insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b1','t2'),('cccccccc-0000-0000-0000-0000000000b1','t3')$$, 'more tags');
select pg_temp.expect_ok($$insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b1','t4'),('cccccccc-0000-0000-0000-0000000000b1','t5')$$, 'fifth tag');
select pg_temp.expect_fail($$insert into public.post_tags(post_id,tag) values ('cccccccc-0000-0000-0000-0000000000b1','t6')$$, 'a sixth tag is refused');
reset role;
set local role anon;
select pg_temp.expect_rows($$select 1 from public.post_tags$$, 5, 'guest sees tags of visible posts only (hidden post''s tag excluded)');
reset role;

-- ── trending ──
insert into public.community_posts(id,author_id,title,body,created_at) values
  ('cccccccc-0000-0000-0000-0000000000c1','11111111-1111-1111-1111-111111111111','Quiet old post','x', now() - interval '3 days'),
  ('cccccccc-0000-0000-0000-0000000000c2','11111111-1111-1111-1111-111111111111','Busy new post','x', now() - interval '1 hour');
insert into public.post_comments(post_id,author_id,body) values ('cccccccc-0000-0000-0000-0000000000c2','22222222-2222-2222-2222-222222222222','a'),('cccccccc-0000-0000-0000-0000000000c2','33333333-3333-3333-3333-333333333333','b');
set local role anon;
select pg_temp.expect_eq((select post_id::text from public.trending_posts(1, 0)), 'cccccccc-0000-0000-0000-0000000000c2', 'the busy recent post ranks first');
select pg_temp.expect_rows($$select 1 from public.trending_posts(50, 0) where post_id='cccccccc-0000-0000-0000-0000000000b2'$$, 0, 'hidden posts never trend');
reset role;

-- ── images: members cannot set image columns; the queue is closed ──
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_ok($$insert into public.community_posts(author_id,title,body) values ('11111111-1111-1111-1111-111111111111','Plain post ok','x')$$, 'normal posting still works');
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body,image_url) values ('11111111-1111-1111-1111-111111111111','With image','x','https://evil.example/x.png')$$, 'members cannot attach an image URL directly');
select pg_temp.expect_fail($$update public.community_posts set image_url='https://evil.example/x.png' where id='cccccccc-0000-0000-0000-0000000000b1'$$, 'members cannot set image_url later either');
select pg_temp.expect_fail($$select * from public.post_image_queue$$, 'members cannot read the image queue');
select pg_temp.expect_fail($$insert into public.post_image_queue(post_id,path,uploaded_by) values ('cccccccc-0000-0000-0000-0000000000b1','p','11111111-1111-1111-1111-111111111111')$$, 'members cannot write the image queue');
reset role;
set local role anon;
select pg_temp.expect_fail($$select * from public.post_image_queue$$, 'guests cannot read the image queue');
reset role;

rollback;
\echo ALL NOTIFICATION AND COMMUNITY CHECKS PASSED
