-- Part 5 of 5 — run after Part 4. "Find Users Profiles": prefix plus trigram, public fields only.

create extension if not exists pg_trgm with schema extensions;

create index if not exists profiles_username_trgm
  on public.profiles using gin ((username::text) gin_trgm_ops);
create index if not exists profiles_display_trgm
  on public.profiles using gin (display_name gin_trgm_ops);

-- Returns public fields only: never an email, an age or a private setting.
-- search_path is fixed; `extensions` is included so the trigram operator and similarity() resolve.
create or replace function public.search_profiles(q text, max_rows integer default 20)
returns table (id uuid, username text, display_name text, avatar_url text, followers integer)
language sql stable security definer set search_path = public, extensions, pg_temp as $$
  select p.id, p.username::text, p.display_name, p.avatar_url,
         (select count(*)::integer from public.follows f where f.following_id = p.id)
  from public.profiles p
  where p.status = 'active'
    and public.can_view_profile(p.id)
    and char_length(btrim(q)) between 2 and 30
    and (p.username::text ilike btrim(q) || '%'
         or p.display_name ilike btrim(q) || '%'
         or p.username::text % btrim(q)
         or p.display_name % btrim(q))
  order by (p.username::text ilike btrim(q) || '%') desc,
           similarity(p.username::text, btrim(q)) desc,
           p.points desc
  limit least(greatest(max_rows, 1), 30);
$$;
revoke all on function public.search_profiles(text, integer) from public;
grant execute on function public.search_profiles(text, integer) to anon, authenticated;

-- VERIFY (expect: rows or an empty result, no error)
-- select * from public.search_profiles('ab', 5);
