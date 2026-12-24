-- Langkah 3.6: foto temuan di penyimpanan privat. Hanya menambah wadah, dua fungsi, dan aturan akses; tidak mengubah data kebun.
-- Jalur berkas: <id temuan>/<acak>.webp|jpg|png. Hak akses mengikuti akun dan izin di aplikasi.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('pf-incident-photos','pf-incident-photos',false,5242880,array['image/webp','image/jpeg','image/png']);

create function public.pf_incident_access(p_action text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select case when u->'permissionOverrides'->'revoke' ? p.name then false when u->'permissionOverrides'->'grant' ? p.name then true
   else u->>'role'=any(case p_action when 'view' then array['OWNER','MANAGER','OPERATOR'] else array['OWNER','MANAGER'] end) end
  from public.pf_runtime_state s,lateral jsonb_array_elements(s.payload->'staff') u,(select 'incidents.'||p_action as name) p
  where s.id=1 and p_action in('view','manage') and u->>'id'=auth.uid()::text and u->>'isActive'='true' and coalesce(u->>'mustChangePassword','false')<>'true'),false)
$$;
-- Yang boleh menambah foto: pelapor, penanggung jawab, atau pengelola temuan. Paling banyak enam foto per temuan.
create function public.pf_incident_photo_add(p_name text) returns boolean language sql stable security definer set search_path='' as $$
 select p_name ~ '^[A-Za-z0-9-]{1,64}/[0-9a-f-]{36}\.(webp|jpg|png)$' and public.pf_incident_access('view')
  and (select count(*) from storage.objects o where o.bucket_id='pf-incident-photos' and o.name like split_part(p_name,'/',1)||'/%')<6
  and exists(select 1 from public.pf_runtime_state s,lateral jsonb_array_elements(s.payload->'incidents') i where s.id=1 and i->>'id'=split_part(p_name,'/',1)
   and (auth.uid()::text in(i->>'reporterId',i->>'responsibleId') or public.pf_incident_access('manage')))
$$;
revoke all on function public.pf_incident_access(text),public.pf_incident_photo_add(text) from public,anon;
grant execute on function public.pf_incident_access(text),public.pf_incident_photo_add(text) to authenticated;

create policy pf_incident_photo_read on storage.objects for select to authenticated using(bucket_id='pf-incident-photos' and (select public.pf_incident_access('view')));
create policy pf_incident_photo_add on storage.objects for insert to authenticated with check(bucket_id='pf-incident-photos' and public.pf_incident_photo_add(name));
create policy pf_incident_photo_remove on storage.objects for delete to authenticated using(bucket_id='pf-incident-photos' and (select public.pf_incident_access('view')) and (owner_id=(select auth.uid())::text or (select public.pf_incident_access('manage'))));
commit;
-- Batal: hapus isi wadah lewat Storage, lalu
-- drop policy pf_incident_photo_read on storage.objects; drop policy pf_incident_photo_add on storage.objects; drop policy pf_incident_photo_remove on storage.objects;
-- drop function public.pf_incident_photo_add,public.pf_incident_access;
