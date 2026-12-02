-- Alternate titles are searchable through the generated search_alt column and stay in sync on update.
do $$
declare n int;
begin
  insert into public.anime(slug,title,alt_titles) values ('zz-alt-test','Alt Test','{"Shingeki Zeta","Quux"}');
  select count(*) into n from public.anime where search_alt ilike '%shingeki z%' and slug='zz-alt-test';
  if n <> 1 then raise exception 'FAIL: alt title not searchable'; end if;
  update public.anime set alt_titles='{"Renamed"}' where slug='zz-alt-test';
  select count(*) into n from public.anime where search_alt ilike '%quux%' and slug='zz-alt-test';
  if n <> 0 then raise exception 'FAIL: stale alt title after update'; end if;
  select count(*) into n from public.anime where search_alt ilike '%renamed%' and slug='zz-alt-test';
  if n <> 1 then raise exception 'FAIL: new alt title not searchable'; end if;
  delete from public.anime where slug='zz-alt-test';
  raise notice 'PASS: alt titles searchable and kept in sync';
end $$;
