-- Part 6: owner-controlled public settings (player, appearance, features, seo) must reach guests, and only guests' read, never write.
\set ON_ERROR_STOP on
\set QUIET on
begin;
insert into public.site_settings(key,value,is_public) values
  ('player','{"autoNext":true,"speeds":[1],"defaultQuality":720,"showSpeed":false,"showQuality":true,"showPip":false}',true),
  ('appearance','{"logoUrl":"https://x.test/l.png","footerText":"hi","hiddenNav":["/news"],"cardStyle":"compact"}',true),
  ('features','{"community":false}',true),
  ('secret_internal','{"x":1}',false)
on conflict (key) do update set value = excluded.value, is_public = excluded.is_public;

create function pg_temp.expect_eq(actual text, expected text, label text) returns void language plpgsql as $$
begin if actual is distinct from expected then raise exception 'FAIL  % — expected %, got %', label, expected, actual; end if; raise notice 'PASS  %', label; end $$;
create function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin begin execute sql; exception when others then raise notice 'PASS  %  (%)', label, sqlerrm; return; end;
  raise exception 'FAIL  % — statement unexpectedly succeeded', label; end $$;
create function pg_temp.expect_affected(sql text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin execute sql; get diagnostics n = row_count;
  if n <> expected then raise exception 'FAIL  % — expected % rows affected, got %', label, expected, n; end if; raise notice 'PASS  %', label; end $$;

set local role anon; select set_config('request.jwt.claim.sub','',true);
select pg_temp.expect_eq((select value->>'showPip' from public.site_settings where key='player'), 'false', 'a guest reads the Owner''s player options');
select pg_temp.expect_eq((select value->>'defaultQuality' from public.site_settings where key='player'), '720', 'a guest reads the default quality');
select pg_temp.expect_eq((select value->>'cardStyle' from public.site_settings where key='appearance'), 'compact', 'a guest reads the appearance settings');
select pg_temp.expect_eq((select value->>'community' from public.site_settings where key='features'), 'false', 'a guest reads the feature switches');
select pg_temp.expect_eq((select count(*)::text from public.site_settings where key='secret_internal'), '0', 'a non-public setting stays hidden from guests');
select pg_temp.expect_fail($$update public.site_settings set value='{}' where key='features'$$, 'a guest cannot change settings');
reset role;

insert into auth.users(id,email) values ('11111111-1111-1111-1111-111111111111','a@example.test');
insert into public.profiles(id,username,display_name,status) values ('11111111-1111-1111-1111-111111111111','alice','Alice','active');
set local role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',true);
select pg_temp.expect_eq((select count(*)::text from public.site_settings where key='appearance'), '1', 'a member reads the appearance settings');
select pg_temp.expect_fail($$update public.site_settings set value='{}' where key='features'$$, 'a member cannot change settings');
select pg_temp.expect_fail($$insert into public.site_settings(key,value,is_public) values ('x','{}',true)$$, 'a member cannot add settings');
reset role;

-- Owner-uploaded art bucket (only where Storage exists; the plain-Postgres test stub has none).
do $$ begin
  if to_regclass('storage.buckets') is not null then
    if not exists (select 1 from storage.buckets where id='site-art' and public and file_size_limit = 3145728) then raise exception 'FAIL  site-art bucket missing or misconfigured'; end if;
    raise notice 'PASS  site-art bucket is public, 3 MB';
  else raise notice 'SKIP  no storage schema in this database'; end if;
end $$;
select 'ALL SITE-SETTINGS CHECKS PASSED' as result;
rollback;
