-- Optional staging-only media bucket. Files are PUBLIC once uploaded, even when
-- their URLs are not yet linked in a publication. UI requires explicit consent.
-- Never upload private records, participant photos without permission, or credentials.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('pf-website-media','pf-website-media',true,5242880,array['image/jpeg','image/png','image/webp']);
-- No INSERT, UPDATE, DELETE or LIST policy for anon/authenticated.
-- The authenticated Edge server issues narrowly scoped signed upload URLs.
commit;
