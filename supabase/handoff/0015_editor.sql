begin;
do $editor$
declare d jsonb; n integer; m jsonb; updated jsonb;
begin
select payload,version into d,n from public.pf_runtime_state where id=1 for update;
if (select count(*) from jsonb_array_elements(d->'staff') x where x->>'role'='MANAGER' and x->>'isActive'='true')<>1 then raise exception 'Check manager identity'; end if;
select x into m from jsonb_array_elements(d->'staff') x where x->>'role'='MANAGER' and x->>'isActive'='true';
if coalesce(m->'permissionOverrides'->'revoke','[]') ? 'cms.manage' then raise exception 'Explicit denial'; end if;
if not coalesce(m->'permissionOverrides'->'grant','[]') ? 'cms.manage' then
select jsonb_agg(case when x->>'id'=m->>'id' then x||jsonb_build_object('permissionOverrides',coalesce(x->'permissionOverrides','{}')||jsonb_build_object('grant',coalesce(x->'permissionOverrides'->'grant','[]')||'["cms.manage"]'::jsonb)) else x end order by ord) into updated from jsonb_array_elements(d->'staff') with ordinality t(x,ord);
update public.pf_runtime_state set version=n+1,updated_at=now(),payload=d||jsonb_build_object('staff',updated,'auditLogs',coalesce(d->'auditLogs','[]')||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'actorId','system','actorName','Sistem atas izin pemilik','actorRole','OWNER','action','CMS_ACCESS','entityType','staff','entityId',m->>'id','summary','Manajer diizinkan mengelola draf CMS. Publikasi tetap khusus Owner.','createdAt',now()))) where id=1 and version=n;
end if;
end $editor$;
commit;
