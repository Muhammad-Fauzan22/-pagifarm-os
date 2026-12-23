-- Candidate handoff: run ONLY in isolated staging after review. No seed, no migration of production.
-- Five private CMS tables + revision metadata + public projection.
begin;
create table public.pf_cms_revision (
  id integer primary key check (id=1),
  revision integer not null default 0 check(revision>=0),
  updated_by text,
  updated_at timestamptz not null default now()
);
insert into public.pf_cms_revision(id) values(1);
create table public.pf_cms_site_settings (
  id text primary key check(id ~ '^[a-zA-Z0-9._:-]{1,100}$'),
  data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
create table public.pf_cms_site_strings (
  id text primary key check(id ~ '^[a-zA-Z0-9._:-]{1,100}$'),
  data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
create table public.pf_cms_page_sections (
  id text primary key check(id ~ '^[a-zA-Z0-9._:-]{1,100}$'),
  data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
create table public.pf_cms_content_posts (
  id text primary key check(id ~ '^[a-zA-Z0-9._:-]{1,100}$'),
  data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
create table public.pf_cms_content_placements (
  id text primary key check(id ~ '^[a-zA-Z0-9._:-]{1,100}$'),
  data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
-- OS-owned sales offering/package masters. These are not transaction/event copies.
create table public.pf_cms_catalog_products (
 id text primary key check(id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
create table public.pf_cms_catalog_programs (
 id text primary key check(id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=15000)
);
create table public.pf_website_publication (
 id integer primary key check(id=1),
 revision integer not null check(revision>=0),
 published_at timestamptz not null,
 payload jsonb not null check(jsonb_typeof(payload)='object')
);
alter table public.pf_cms_revision enable row level security;
revoke all on public.pf_cms_revision from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_revision to service_role;
alter table public.pf_cms_site_settings enable row level security;
revoke all on public.pf_cms_site_settings from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_site_settings to service_role;
alter table public.pf_cms_site_strings enable row level security;
revoke all on public.pf_cms_site_strings from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_site_strings to service_role;
alter table public.pf_cms_page_sections enable row level security;
revoke all on public.pf_cms_page_sections from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_page_sections to service_role;
alter table public.pf_cms_content_posts enable row level security;
revoke all on public.pf_cms_content_posts from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_content_posts to service_role;
alter table public.pf_cms_content_placements enable row level security;
revoke all on public.pf_cms_content_placements from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_content_placements to service_role;
alter table public.pf_website_publication enable row level security;
revoke all on public.pf_website_publication from public,anon,authenticated;
grant select,insert,update,delete on public.pf_website_publication to service_role;
alter table public.pf_cms_catalog_products enable row level security;
alter table public.pf_cms_catalog_programs enable row level security;
revoke all on public.pf_cms_catalog_products,public.pf_cms_catalog_programs from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_catalog_products,public.pf_cms_catalog_programs to service_role;
grant select on public.pf_website_publication to anon,authenticated;
create policy published_snapshot_read on public.pf_website_publication for select to anon,authenticated using(id=1);

-- The actor comes solely from pagifarm-api's validated JWT. Recheck membership
-- while locking the runtime row so a concurrent role revocation cannot race.
create function public.pf_cms_check_actor(p_actor text,p_publish boolean) returns void
language plpgsql security invoker set search_path='' as $$
declare v jsonb;
begin
  select u into v from public.pf_runtime_state s cross join lateral jsonb_array_elements(s.payload->'staff') u
  where s.id=1 and u->>'id'=p_actor for share of s;
  if v is null or coalesce(v->>'isActive','false')<>'true' or coalesce(v->>'mustChangePassword','false')='true'
  or (p_publish and v->>'role'<>'OWNER')
  or coalesce(v->'permissionOverrides'->'revoke','[]'::jsonb) ? 'cms.manage'
  or not (v->>'role'='OWNER' or coalesce(v->'permissionOverrides'->'grant','[]'::jsonb) ? 'cms.manage')
  then raise exception 'Akses CMS ditolak' using errcode='42501'; end if;
end $$;

create function public.pf_cms_read(p_actor text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_revision integer; v_pub public.pf_website_publication%rowtype; v_groups jsonb;
begin
 perform public.pf_cms_check_actor(p_actor,false);
 select revision into v_revision from public.pf_cms_revision where id=1 for share;
 select * into v_pub from public.pf_website_publication where id=1;
 select jsonb_build_object(
 'site_settings',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_site_settings),
 'site_strings',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_site_strings),
 'page_sections',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_page_sections),
 'content_posts',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_content_posts),
 'content_placements',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_content_placements),
 'catalog_products',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_catalog_products),
 'catalog_programs',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data) order by id),'[]'::jsonb) from public.pf_cms_catalog_programs)) into v_groups;
 return jsonb_build_object('revision',v_revision,'published_revision',v_pub.revision,'published_at',v_pub.published_at,'groups',v_groups,'catalog_inventory',coalesce((select jsonb_agg(jsonb_build_object('id',i->>'id','name',i->>'name','sku',i->>'sku','unit',i->>'unit') order by i->>'name') from public.pf_runtime_state s cross join lateral jsonb_array_elements(s.payload->'inventoryItems') i where s.id=1 and i->>'isActive'='true'),'[]'::jsonb));
end $$;

create function public.pf_cms_mutate(p_actor text,p_expected integer,p_group text,p_id text,p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_revision integer; v_table text;
begin
 perform public.pf_cms_check_actor(p_actor,false);
 if p_group not in ('site_settings','site_strings','page_sections','content_posts','content_placements','catalog_products','catalog_programs') then raise exception 'Grup tidak valid'; end if;
 if p_id !~ '^[a-zA-Z0-9._:-]{1,100}$' then raise exception 'ID tidak valid'; end if;
 select revision into v_revision from public.pf_cms_revision where id=1 for update;
 if v_revision<>p_expected then raise exception 'Revisi CMS berubah' using errcode='40001'; end if;
 v_table:='pf_cms_'||p_group;
 if p_data is null then
   if p_group='content_posts' then delete from public.pf_cms_content_placements where data->>'content_id'=p_id; end if;
   execute format('delete from public.%I where id=$1',v_table) using p_id;
 else
   if p_group='content_placements' and not exists(select 1 from public.pf_cms_content_posts where id=p_data->>'content_id') then raise exception 'Konten tidak ditemukan'; end if;
   if p_group='catalog_products' and p_data->>'status'='ready' and not exists(
     select 1 from public.pf_runtime_state s cross join lateral jsonb_array_elements(s.payload->'inventoryItems') i
     where s.id=1 and i->>'id'=p_data->>'inventory_item_id' and i->>'isActive'='true'
   ) then raise exception 'Item persediaan tidak aktif atau belum dipetakan'; end if;
   execute format('insert into public.%I(id,data) values($1,$2) on conflict(id) do update set data=excluded.data',v_table) using p_id,p_data;
 end if;
 update public.pf_cms_revision set revision=revision+1,updated_by=p_actor,updated_at=now() where id=1;
 return public.pf_cms_read(p_actor);
end $$;

create function public.pf_cms_publish(p_actor text,p_expected integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare v_revision integer; v_payload jsonb;
begin
 perform public.pf_cms_check_actor(p_actor,true);
 select revision into v_revision from public.pf_cms_revision where id=1 for update;
 if v_revision<>p_expected then raise exception 'Revisi CMS berubah' using errcode='40001'; end if;
 -- Only explicit ready, rights-cleared posts with active placements are projected.
 select jsonb_build_object(
 'schema_version',1,
 'settings',coalesce((select data from public.pf_cms_site_settings where id='global'),'{}'::jsonb),
 'strings',coalesce((select jsonb_object_agg(id,data->>'value') from public.pf_cms_site_strings),'{}'::jsonb),
 'sections',coalesce((select jsonb_agg(data order by id) from public.pf_cms_page_sections),'[]'::jsonb),
 'posts',coalesce((select jsonb_agg((p.data-'status'-'rights_confirmed')||jsonb_build_object('id',p.id,'status','published','media_type','video','tags','[]'::jsonb) order by p.id)
 from public.pf_cms_content_posts p where p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'
 and exists(select 1 from public.pf_cms_content_placements x where x.data->>'content_id'=p.id and x.data->>'is_active'='true')),'[]'::jsonb),
 'catalog_products',coalesce((select jsonb_agg((p.data-'status'-'rights_confirmed'-'inventory_item_id'-'review_note'-'price_idr'-'reference_price_idr')||jsonb_build_object('id',p.id,'price_idr',case when p.data->>'price_confirmed'='true' and p.data->>'price_valid_until'>=to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD') then p.data->'price_idr' else 'null'::jsonb end,'reference_price_idr',case when p.data->>'price_confirmed'='true' and p.data->>'price_valid_until'>=to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD') then p.data->'reference_price_idr' else 'null'::jsonb end) order by p.id)
 from public.pf_cms_catalog_products p where p.data->>'status'='ready' and p.data->>'rights_confirmed'='true' and exists(select 1 from public.pf_runtime_state s cross join lateral jsonb_array_elements(s.payload->'inventoryItems') i where s.id=1 and i->>'id'=p.data->>'inventory_item_id' and i->>'isActive'='true')),'[]'::jsonb),
 'catalog_programs',coalesce((select jsonb_agg((p.data-'status'-'rights_confirmed'-'review_note'-'price_idr'-'reference_price_idr')||jsonb_build_object('id',p.id,'price_idr',case when p.data->>'price_confirmed'='true' and p.data->>'price_valid_until'>=to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD') then p.data->'price_idr' else 'null'::jsonb end,'reference_price_idr',case when p.data->>'price_confirmed'='true' and p.data->>'price_valid_until'>=to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD') then p.data->'reference_price_idr' else 'null'::jsonb end) order by p.id)
 from public.pf_cms_catalog_programs p where p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'),'[]'::jsonb),
 'placements',coalesce((select jsonb_agg(x.data||jsonb_build_object('id',x.id) order by (x.data->>'sort_order')::integer,x.id)
 from public.pf_cms_content_placements x join public.pf_cms_content_posts p on p.id=x.data->>'content_id'
 where x.data->>'is_active'='true' and p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'),'[]'::jsonb)
 ) into v_payload;
 insert into public.pf_website_publication(id,revision,published_at,payload) values(1,v_revision,now(),v_payload)
 on conflict(id) do update set revision=excluded.revision,published_at=excluded.published_at,payload=excluded.payload;
 return public.pf_cms_read(p_actor);
end $$;
revoke all on function public.pf_cms_check_actor(text,boolean) from public,anon,authenticated;
grant execute on function public.pf_cms_check_actor(text,boolean) to service_role;
revoke all on function public.pf_cms_read(text) from public,anon,authenticated;
grant execute on function public.pf_cms_read(text) to service_role;
revoke all on function public.pf_cms_mutate(text,integer,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.pf_cms_mutate(text,integer,text,text,jsonb) to service_role;
revoke all on function public.pf_cms_publish(text,integer) from public,anon,authenticated;
grant execute on function public.pf_cms_publish(text,integer) to service_role;
commit;
