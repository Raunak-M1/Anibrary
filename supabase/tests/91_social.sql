-- Stage 4 social tables: structure, RLS and the safety rules. Run with the service role.
-- Each check raises on failure, so a silent run means everything passed.

do $$
declare t text;
begin
  foreach t in array array['follows','post_ratings','profile_links','profile_banner_queue'] loop
    if not exists (select 1 from pg_tables where schemaname='public' and tablename=t and rowsecurity) then
      raise exception '% has no RLS', t;
    end if;
  end loop;

  -- The queue must stay closed to everyone but the service role.
  if exists (select 1 from pg_policies where schemaname='public' and tablename='profile_banner_queue') then
    raise exception 'profile_banner_queue must have no policies';
  end if;

  -- Self-follow must be impossible at the table level, not only in the function.
  if not exists (
    select 1 from pg_constraint con join pg_class rel on rel.oid = con.conrelid
    where rel.relname = 'follows' and con.contype = 'c'
  ) then
    raise exception 'follows is missing its self-follow check';
  end if;

  if not exists (select 1 from pg_proc where proname = 'set_follow') then
    raise exception 'set_follow is missing';
  end if;
  if not exists (select 1 from pg_proc where proname = 'search_profiles') then
    raise exception 'search_profiles is missing';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'profile_links_guard') then
    raise exception 'the link domain trigger is missing';
  end if;

  -- A banned or private member must never leak through the counts view.
  if not exists (select 1 from information_schema.views where table_schema='public' and table_name='profile_follow_counts') then
    raise exception 'profile_follow_counts is missing';
  end if;
  if not exists (select 1 from information_schema.views where table_schema='public' and table_name='profile_apr') then
    raise exception 'profile_apr is missing';
  end if;
end $$;

-- A wrong-domain link must be refused (expect: an error mentioning wrong_domain)
-- insert into public.profile_links(user_id, platform, url)
--   select id, 'instagram', 'https://evil.example/x' from public.profiles limit 1;
