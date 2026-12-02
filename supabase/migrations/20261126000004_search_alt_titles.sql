-- Search the alternate-titles list with the same ILIKE used for title/english/native.
-- PostgREST cannot do a partial match inside a text[] column, so keep a stored, indexed text copy.
-- array_to_string is only STABLE, so wrap it in a function declared IMMUTABLE (safe: text[] with ' ' separator has no locale/time dependence).
create or replace function public.immutable_join(text[]) returns text
  language sql immutable parallel safe
  as $$ select array_to_string($1, ' ') $$;

alter table public.anime
  add column if not exists search_alt text generated always as (public.immutable_join(alt_titles)) stored;

create index if not exists anime_search_alt_trgm on public.anime using gin (search_alt gin_trgm_ops);
create index if not exists anime_title_en_trgm on public.anime using gin (title_english gin_trgm_ops);
