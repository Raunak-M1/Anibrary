-- Run after migrations + 00_supabase_stub.sql (stub is not needed on real Supabase).
-- Each check raises on failure; the script prints PASS lines and aborts on the first FAIL.
\set ON_ERROR_STOP on
\set QUIET on
begin;

-- fixtures (as superuser/service)
insert into auth.users(id,email) values
  ('11111111-1111-1111-1111-111111111111','a@example.test'),
  ('22222222-2222-2222-2222-222222222222','b@example.test');
insert into public.profiles(id,username,display_name,age) values
  ('11111111-1111-1111-1111-111111111111','alice','Alice',20),
  ('22222222-2222-2222-2222-222222222222','bob','Bob',22);
insert into public.anime(id,slug,title,is_demo) values ('aaaaaaaa-0000-0000-0000-000000000001','demo-show','Demo Show',true);
insert into public.seasons(id,anime_id,number) values ('bbbbbbbb-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',1);
insert into public.episodes(id,season_id,number,is_published,duration_seconds) values
  ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000001',1,true,1400),
  ('cccccccc-0000-0000-0000-000000000002','bbbbbbbb-0000-0000-0000-000000000001',2,false,1400);
insert into public.video_servers(id,label,enabled) values
  ('dddddddd-0000-0000-0000-000000000001','HD-1',true),
  ('dddddddd-0000-0000-0000-000000000002','HD-2',false);
insert into public.video_sources(id,episode_id,server_id,url,provider_type,enabled,authorization_note,notes) values
  ('eeeeeeee-0000-0000-0000-000000000001','cccccccc-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','https://cdn.example.test/a.m3u8','hls',true,'demo','INTERNAL NOTE'),
  ('eeeeeeee-0000-0000-0000-000000000002','cccccccc-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000002','https://cdn.example.test/b.m3u8','hls',true,'demo',null),  -- server disabled
  ('eeeeeeee-0000-0000-0000-000000000003','cccccccc-0000-0000-0000-000000000002','dddddddd-0000-0000-0000-000000000001','https://cdn.example.test/c.m3u8','hls',true,'demo',null);  -- episode unpublished
insert into public.user_watchlists(user_id,anime_id,status) values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000001','watching');
insert into public.owner_accounts(email) values ('owner@example.test');

create function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'PASS  %  (%)', label, sqlerrm; return; end;
  raise exception 'FAIL  % — statement unexpectedly succeeded', label;
end $$;
create function pg_temp.expect_rows(sql text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin execute 'select count(*) from (' || sql || ') q' into n;
  if n <> expected then raise exception 'FAIL  % — expected % rows, got %', label, expected, n; end if;
  raise notice 'PASS  %', label; end $$;

-- ───────── anonymous visitor ─────────
set local role anon;
select pg_temp.expect_rows('select id from public.anime', 1, 'guest can browse anime');
select pg_temp.expect_rows('select id from public.episodes', 1, 'guest sees only published episodes');
select pg_temp.expect_rows('select id from public.video_sources', 1, 'guest sees only enabled source on enabled server of published episode');
select pg_temp.expect_fail('select notes from public.video_sources', 'guest cannot read internal source notes');
select pg_temp.expect_fail('select authorization_note from public.video_sources', 'guest cannot read authorization_note');
select pg_temp.expect_fail('select * from public.owner_accounts', 'guest cannot read owner_accounts');
select pg_temp.expect_fail('select * from public.owner_sessions', 'guest cannot read owner_sessions');
select pg_temp.expect_fail('select * from public.login_events', 'guest cannot read login_events');
select pg_temp.expect_fail('select * from public.admin_audit_logs', 'guest cannot read audit logs');
select pg_temp.expect_fail('select * from public.external_sync_connections', 'guest cannot read sync tokens');
select pg_temp.expect_fail('select age from public.profiles', 'guest cannot read profile age');
select pg_temp.expect_fail('select * from public.user_watchlists', 'guest cannot read watchlists');
select pg_temp.expect_fail($$select public.username_available('x_user')$$, 'guest cannot call username_available directly');
select pg_temp.expect_fail($$insert into public.anime(slug,title) values ('hack','Hack')$$, 'guest cannot insert anime');
reset role;

-- ───────── signed-in user A ─────────
set local role authenticated;
set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select pg_temp.expect_fail($$update public.profiles set age = 99 where id = auth.uid()$$, 'user cannot edit own age column');
select pg_temp.expect_fail($$update public.profiles set status = 'active', points = 9999 where id = auth.uid()$$, 'user cannot edit status/points');
select pg_temp.expect_fail($$insert into public.user_roles(user_id,role) values (auth.uid(),'user')$$, 'user cannot write user_roles');
select pg_temp.expect_fail($$insert into public.owner_accounts(email) values ('me@example.test')$$, 'user cannot create an Owner');
select pg_temp.expect_fail($$update public.owner_accounts set email = 'me@example.test'$$, 'user cannot modify Owner');
select pg_temp.expect_fail($$insert into public.admin_audit_logs(actor,action,result) values ('x','y','success')$$, 'user cannot write audit logs');
select pg_temp.expect_fail($$insert into public.video_sources(episode_id,server_id,url,provider_type,authorization_note) values ('cccccccc-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','https://x.test/y','hls','n')$$, 'user cannot add video sources');
select pg_temp.expect_fail($$update public.video_servers set enabled = false$$, 'user cannot disable servers');
select pg_temp.expect_fail($$insert into public.site_settings(key,value) values ('k','{}')$$, 'user cannot change site settings');
update public.profiles set bio = 'hello' where id = auth.uid();
select pg_temp.expect_rows($$select 1 from public.my_profile where age = 20$$, 1, 'user can read own age via my_profile');
select pg_temp.expect_rows($$select 1 from public.user_watchlists$$, 0, 'user cannot see another user''s private watchlist');
select pg_temp.expect_fail($$insert into public.user_watchlists(user_id,anime_id,status) values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000001','planning')$$, 'user cannot write a watchlist row for someone else');
insert into public.user_watchlists(user_id,anime_id,status) values (auth.uid(),'aaaaaaaa-0000-0000-0000-000000000001','planning');
select pg_temp.expect_fail($$insert into public.watch_progress(user_id,episode_id,position_seconds) values ('22222222-2222-2222-2222-222222222222','cccccccc-0000-0000-0000-000000000001',5)$$, 'user cannot write progress for someone else');
insert into public.watch_progress(user_id,episode_id,position_seconds) values (auth.uid(),'cccccccc-0000-0000-0000-000000000001',42);
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body,is_pinned) values (auth.uid(),'Title','Body',true)$$, 'user cannot self-pin a post');
insert into public.community_posts(author_id,title,body) values (auth.uid(),'Hello world','First post');
select pg_temp.expect_fail($$update public.community_posts set is_locked = true where author_id = auth.uid()$$, 'user cannot lock own post (moderation-only column)');
select pg_temp.expect_fail($$insert into public.support_messages(ticket_id,author_id,from_staff,body) values (gen_random_uuid(),auth.uid(),true,'x')$$, 'user cannot post as staff');
reset role;

-- ───────── suspended user ─────────
update public.profiles set status = 'suspended' where username = 'bob';
set local role authenticated;
set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select pg_temp.expect_fail($$insert into public.community_posts(author_id,title,body) values (auth.uid(),'Spam post','spam')$$, 'suspended user cannot post');
reset role;

-- ───────── database-level integrity ─────────
select pg_temp.expect_fail($$insert into public.profiles(id,username,display_name) values (gen_random_uuid(),'zed','No auth user')$$, 'profile must reference a real auth user');
insert into auth.users(id,email) values ('33333333-3333-3333-3333-333333333333','c@example.test');
select pg_temp.expect_fail($$insert into public.profiles(id,username,display_name) values ('33333333-3333-3333-3333-333333333333','ALICE','Dup')$$, 'duplicate username (case-insensitive) rejected');
select pg_temp.expect_fail($$insert into public.profiles(id,username,display_name) values ('33333333-3333-3333-3333-333333333333','owner','Fake')$$, 'reserved username rejected');
select pg_temp.expect_fail($$insert into public.profiles(id,username,display_name) values ('33333333-3333-3333-3333-333333333333','a b','Bad')$$, 'invalid username format rejected');
select pg_temp.expect_fail($$insert into public.episodes(season_id,number) values ('bbbbbbbb-0000-0000-0000-000000000001',1)$$, 'duplicate episode number in a season rejected');
select pg_temp.expect_fail($$insert into public.episodes(season_id,number) values ('bbbbbbbb-0000-0000-0000-000000000001',0)$$, 'episode number must be > 0');
select pg_temp.expect_fail($$insert into public.episodes(season_id,number,intro_start,intro_end) values ('bbbbbbbb-0000-0000-0000-000000000001',9,50,20)$$, 'intro end must be after start');
select pg_temp.expect_fail($$insert into public.episodes(season_id,number,intro_start) values ('bbbbbbbb-0000-0000-0000-000000000001',9,50)$$, 'intro timestamps must be a complete pair');
select pg_temp.expect_fail($$insert into public.video_sources(episode_id,server_id,url,provider_type,authorization_note) values ('cccccccc-0000-0000-0000-000000000001','dddddddd-0000-0000-0000-000000000001','https://z.test/1','hls','dup')$$, 'one source per (episode, server)');
select pg_temp.expect_fail($$insert into public.video_sources(episode_id,server_id,url,provider_type,authorization_note) values ('cccccccc-0000-0000-0000-000000000002','dddddddd-0000-0000-0000-000000000002','http://insecure.test/1','hls','x')$$, 'non-https source URL rejected');
select pg_temp.expect_fail($$insert into public.video_sources(episode_id,server_id,url,provider_type,qualities,authorization_note) values ('cccccccc-0000-0000-0000-000000000002','dddddddd-0000-0000-0000-000000000002','https://x.test/1','hls','{999}','x')$$, 'invalid quality level rejected');
select pg_temp.expect_fail($$insert into public.video_sources(episode_id,server_id,url,provider_type) values ('cccccccc-0000-0000-0000-000000000002','dddddddd-0000-0000-0000-000000000002','https://x.test/1','hls')$$, 'authorization_note is mandatory');
select pg_temp.expect_fail($$insert into public.owner_accounts(email) values ('second@example.test')$$, 'only one Owner row can exist');
select pg_temp.expect_fail($$insert into public.owner_accounts(email,role) values ('x@example.test','admin')$$, 'owner role value is constrained');
insert into public.admin_audit_logs(actor,action,result) values ('owner:test','test','success');
select pg_temp.expect_fail($$update public.admin_audit_logs set result='error'$$, 'audit log rows cannot be updated (even by superuser)');
select pg_temp.expect_fail($$delete from public.admin_audit_logs$$, 'audit log rows cannot be deleted');
select pg_temp.expect_fail($$truncate public.admin_audit_logs$$, 'audit log cannot be truncated');
select pg_temp.expect_fail($$insert into public.user_roles(user_id,role) values ('33333333-3333-3333-3333-333333333333','owner')$$, 'user_roles cannot hold the owner role');

-- service role can verify availability
set local role service_role;
select pg_temp.expect_rows($$select 1 where public.username_available('alice') = false$$, 1, 'service: taken username unavailable');
select pg_temp.expect_rows($$select 1 where public.username_available('Totally_New') = true$$, 1, 'service: free username available');
select pg_temp.expect_rows($$select 1 where public.username_available('admin') = false$$, 1, 'service: reserved username unavailable');
reset role;

rollback;
\echo ALL RLS / CONSTRAINT CHECKS PASSED
