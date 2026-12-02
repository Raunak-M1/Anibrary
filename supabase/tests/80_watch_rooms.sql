-- Part 5 database behaviour: Watch2gether rooms, invite join, roster, chat, host-only control.
\set ON_ERROR_STOP on
\set QUIET on
begin;

insert into auth.users(id,email) values
  ('11111111-1111-1111-1111-111111111111','a@example.test'),('22222222-2222-2222-2222-222222222222','b@example.test'),
  ('33333333-3333-3333-3333-333333333333','c@example.test'),('55555555-5555-5555-5555-555555555555','e@example.test');
insert into public.profiles(id,username,display_name,status,watchlist_visibility) values
  ('11111111-1111-1111-1111-111111111111','alice','Alice','active','private'),
  ('22222222-2222-2222-2222-222222222222','bob','Bob','active','private'),
  ('33333333-3333-3333-3333-333333333333','carol','Carol','active','private'),
  ('55555555-5555-5555-5555-555555555555','erin','Erin','banned','private');
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000009','demo-p5','Demo P5',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000009','aaaaaaaa-0000-0000-0000-000000000009',1);
insert into public.episodes(id,season_id,number,is_published,released_at) values
  ('dddddddd-0000-0000-0000-000000000091','bbbbbbbb-0000-0000-0000-000000000009',1,true, now() - interval '30 days'),
  ('dddddddd-0000-0000-0000-000000000092','bbbbbbbb-0000-0000-0000-000000000009',2,false, null);

create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, true); end $$;
create function pg_temp.expect_affected(sql text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count;
  if n <> expected then raise exception 'FAIL  % — expected % rows affected, got %', label, expected, n; end if;
  raise notice 'PASS  %', label; end $$;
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

-- ── create ──
set local role authenticated; select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_ok($$insert into public.watch_rooms(host_id,invite_code,episode_id) values ('11111111-1111-1111-1111-111111111111','roomcode-aaaaaaaaaaaaaaaa','dddddddd-0000-0000-0000-000000000091')$$, 'a member can open a room');
select pg_temp.expect_fail($$insert into public.watch_rooms(host_id,invite_code) values ('11111111-1111-1111-1111-111111111111','short')$$, 'a weak (short) invite code is rejected');
select pg_temp.expect_fail($$insert into public.watch_rooms(host_id,invite_code) values ('22222222-2222-2222-2222-222222222222','roomcode-spoofhostxxxxxxxx')$$, 'cannot create a room hosted by someone else');
select pg_temp.expect_fail($$insert into public.watch_rooms(host_id,invite_code,episode_id) values ('11111111-1111-1111-1111-111111111111','roomcode-unpublished-xxxx','dddddddd-0000-0000-0000-000000000092')$$, 'an unpublished episode cannot be put in a room');
select pg_temp.expect_fail($$insert into public.watch_rooms(host_id,invite_code,is_playing,position_seconds) values ('11111111-1111-1111-1111-111111111111','roomcode-playingxxxxxxxxx',true,50)$$, 'playback columns cannot be set at insert (column grants)');
select pg_temp.expect_ok($$insert into public.watch_rooms(host_id,invite_code) values ('11111111-1111-1111-1111-111111111111','roomcode-bbbbbbbbbbbbbbbb')$$, 'second room');
select pg_temp.expect_ok($$insert into public.watch_rooms(host_id,invite_code) values ('11111111-1111-1111-1111-111111111111','roomcode-cccccccccccccccc')$$, 'third room');
select pg_temp.expect_fail($$insert into public.watch_rooms(host_id,invite_code) values ('11111111-1111-1111-1111-111111111111','roomcode-dddddddddddddddd')$$, 'at most 3 open rooms per host');
reset role;
delete from public.watch_rooms where invite_code in ('roomcode-bbbbbbbbbbbbbbbb','roomcode-cccccccccccccccc');
create temp table r as select id from public.watch_rooms where invite_code = 'roomcode-aaaaaaaaaaaaaaaa';
grant select on r to authenticated, anon;

-- ── join by code ──
set local role authenticated; select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.expect_rows($$select 1 from public.watch_rooms$$, 0, 'a non-member cannot see the room');
select pg_temp.expect_eq((select public.join_room('roomcode-wrongwrongwrong')::text), null, 'wrong code → null, no hint');
select pg_temp.expect_eq((select (public.join_room('roomcode-aaaaaaaaaaaaaaaa') = (select id from r))::text), 'true', 'right code joins and returns the room id');
select pg_temp.expect_rows($$select 1 from public.watch_rooms$$, 1, 'the member now sees the room');
select pg_temp.expect_rows($$select 1 from public.room_roster((select id from r))$$, 2, 'roster lists host and member');
select pg_temp.expect_eq((select public.join_room('roomcode-aaaaaaaaaaaaaaaa') is not null)::text, 'true', 'joining twice is harmless');
select pg_temp.expect_rows($$select 1 from public.watch_room_members$$, 1, '…and does not duplicate the member row');
select pg_temp.expect_fail($$insert into public.watch_room_members(room_id,user_id) values ((select id from r),'22222222-2222-2222-2222-222222222222')$$, 'no direct insert into members (code check cannot be skipped)');
reset role;
set local role authenticated; select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select pg_temp.expect_eq((select public.join_room('roomcode-aaaaaaaaaaaaaaaa')::text), null, 'a banned user cannot join');
reset role;
set local role anon; select set_config('request.jwt.claim.sub','',true);
select pg_temp.expect_fail($$select * from public.watch_rooms$$, 'guests cannot read rooms');
select pg_temp.expect_fail($$select public.join_room('roomcode-aaaaaaaaaaaaaaaa')$$, 'guests cannot join');
reset role;

-- ── only the host controls playback ──
set local role authenticated; select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.expect_affected($$update public.watch_rooms set is_playing = true, position_seconds = 99$$, 0, 'a member cannot change playback (0 rows updated)');
reset role;
set local role authenticated; select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_ok($$update public.watch_rooms set is_playing = true, position_seconds = 42 where id = (select id from r)$$, 'the host sets playback');
select pg_temp.expect_fail($$update public.watch_rooms set host_id = '22222222-2222-2222-2222-222222222222' where id = (select id from r)$$, 'the host cannot hand over host_id (column grant)');
select pg_temp.expect_fail($$update public.watch_rooms set episode_id = 'dddddddd-0000-0000-0000-000000000092' where id = (select id from r)$$, 'cannot switch to an unpublished episode');
reset role;
select pg_temp.expect_eq((select position_seconds::text from public.watch_rooms where id=(select id from r)), '42', 'the stored position is the host’s');
update public.watch_rooms set state_updated_at = now() - interval '1 hour' where id=(select id from r);
set local role authenticated; select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
update public.watch_rooms set position_seconds = 60 where id = (select id from r);
reset role;
select pg_temp.expect_eq((select (state_updated_at > now() - interval '1 minute')::text from public.watch_rooms where id=(select id from r)), 'true', 'a playback change refreshes state_updated_at');

-- ── state read ──
set local role authenticated; select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.expect_rows($$select 1 from public.room_state((select id from r))$$, 1, 'a member reads the room state');
select pg_temp.expect_eq((select (age_ms between 0 and 60000)::text from public.room_state((select id from r))), 'true', 'state age comes from the database clock');
reset role;
set local role authenticated; select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_rows($$select 1 from public.room_state((select id from r))$$, 0, 'a non-member gets no state');
reset role;

-- ── chat ──
set local role authenticated; select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.expect_ok($$insert into public.watch_room_messages(room_id,user_id,body) values ((select id from r),'22222222-2222-2222-2222-222222222222','hello room')$$, 'a member can chat');
select pg_temp.expect_fail($$insert into public.watch_room_messages(room_id,user_id,body) values ((select id from r),'11111111-1111-1111-1111-111111111111','as alice')$$, 'cannot chat as someone else');
select pg_temp.expect_fail($$insert into public.watch_room_messages(room_id,user_id,body) values ((select id from r),'22222222-2222-2222-2222-222222222222','   ')$$, 'blank messages are rejected');
select pg_temp.expect_fail($$insert into public.watch_room_messages(room_id,user_id,body) values ((select id from r),'22222222-2222-2222-2222-222222222222',repeat('x',501))$$, 'over 500 characters is rejected');
select pg_temp.expect_ok($$insert into public.watch_room_messages(room_id,user_id,body) select (select id from r),'22222222-2222-2222-2222-222222222222','m'||g from generate_series(1,6) g$$, 'six quick messages fit');
select pg_temp.expect_fail($$insert into public.watch_room_messages(room_id,user_id,body) select (select id from r),'22222222-2222-2222-2222-222222222222','flood'||g from generate_series(1,3) g$$, 'flood guard stops the 9th message in 10 seconds');
reset role;
set local role authenticated; select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_rows($$select 1 from public.watch_room_messages$$, 0, 'a non-member cannot read the chat');
select pg_temp.expect_fail($$insert into public.watch_room_messages(room_id,user_id,body) values ((select id from r),'33333333-3333-3333-3333-333333333333','let me in')$$, 'a non-member cannot post');
reset role;

-- ── host removes a member, member leaves ──
set local role authenticated; select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_affected($$delete from public.watch_room_members where user_id='22222222-2222-2222-2222-222222222222'$$, 1, 'the host can remove a member');
reset role;
set local role authenticated; select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
select pg_temp.expect_rows($$select 1 from public.watch_rooms$$, 0, 'a removed member loses access');
reset role;
set local role authenticated; select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_ok($$select public.join_room('roomcode-aaaaaaaaaaaaaaaa')$$, 'carol joins');
select pg_temp.expect_affected($$delete from public.watch_room_members where user_id='33333333-3333-3333-3333-333333333333'$$, 1, 'a member can leave');
reset role;

-- ── room size ──
insert into auth.users(id,email) select ('00000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid, 'u'||g||'@example.test' from generate_series(1,19) g;
insert into public.profiles(id,username,display_name,status) select ('00000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid, 'user'||g, 'User '||g, 'active' from generate_series(1,19) g;
insert into public.watch_room_members(room_id,user_id) select (select id from r), ('00000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid from generate_series(1,19) g;
set local role authenticated; select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_eq((select public.join_room('roomcode-aaaaaaaaaaaaaaaa')::text), null, 'a full room (20 incl. host) refuses more');
reset role;
delete from public.watch_room_members where user_id::text like '00000000-0000-0000-0000-%';

-- ── closing ──
set local role authenticated; select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
select pg_temp.expect_ok($$update public.watch_rooms set closed_at = now() where id = (select id from r)$$, 'the host closes the room');
select pg_temp.expect_fail($$update public.watch_rooms set closed_at = null where id = (select id from r)$$, 'a closed room cannot be reopened');
select pg_temp.expect_fail($$insert into public.watch_room_messages(room_id,user_id,body) values ((select id from r),'11111111-1111-1111-1111-111111111111','still here?')$$, 'no chat in a closed room');
reset role;
set local role authenticated; select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_eq((select public.join_room('roomcode-aaaaaaaaaaaaaaaa')::text), null, 'a closed room cannot be joined');
reset role;

select 'ALL WATCH2GETHER CHECKS PASSED' as result;
rollback;
