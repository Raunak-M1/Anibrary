-- Owner-uploaded artwork: posters, backdrops, logo, social-share image. Public read; only the server (service role, after the Owner check) writes.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('site-art', 'site-art', true, 3145728, array['image/png','image/jpeg','image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
  end if;
end $$;
-- No policy on storage.objects for this bucket: browsers can read public files but cannot write.
