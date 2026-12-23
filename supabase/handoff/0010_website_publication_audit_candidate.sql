-- Isolated staging candidate. Keep audit metadata and publication snapshots private.
-- Historical snapshot restore must go through reviewed draft + fresh publication,
-- not blindly restore a historical payload with expired prices or removed rights.
begin;
create table public.pf_cms_audit (
 id bigint generated always as identity primary key,
 actor_id text not null,
 action text not null check(action in ('save_draft','delete_draft','publish')),
 group_key text, record_id text,
 revision integer not null check(revision>=0),
 created_at timestamptz not null default now()
);
create table public.pf_cms_publication_history (
 id bigint generated always as identity primary key,
 actor_id text not null, revision integer not null check(revision>=0),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 published_at timestamptz not null default now()
);
alter table public.pf_cms_audit enable row level security;
alter table public.pf_cms_publication_history enable row level security;
revoke all on public.pf_cms_audit,public.pf_cms_publication_history from public,anon,authenticated,service_role;
grant select,insert on public.pf_cms_audit,public.pf_cms_publication_history to service_role;
grant usage,select on sequence public.pf_cms_audit_id_seq,public.pf_cms_publication_history_id_seq to service_role;
create or replace function public.pf_cms_mutate(p_actor text,p_expected integer,p_group text,p_id text,p_data jsonb) returns jsonb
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
 insert into public.pf_cms_audit(actor_id,action,group_key,record_id,revision)
 values(p_actor,case when p_data is null then 'delete_draft' else 'save_draft' end,p_group,p_id,v_revision+1);
 return public.pf_cms_read(p_actor);
end $$;

create or replace function public.pf_cms_publish(p_actor text,p_expected integer) returns jsonb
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
 insert into public.pf_cms_publication_history(actor_id,revision,payload) values(p_actor,v_revision,v_payload);
 insert into public.pf_cms_audit(actor_id,action,revision) values(p_actor,'publish',v_revision);
 return public.pf_cms_read(p_actor);
end $$;
create function public.pf_cms_history(p_actor text,p_limit integer default 50) returns jsonb
language plpgsql security invoker set search_path='' as $$
begin
 perform public.pf_cms_check_actor(p_actor,true);
 return jsonb_build_object('events',coalesce((select jsonb_agg(to_jsonb(a) order by id desc)
 from (select id,actor_id,action,group_key,record_id,revision,created_at from public.pf_cms_audit order by id desc limit least(100,greatest(1,p_limit))) a),'[]'::jsonb),
 'publications',coalesce((select jsonb_agg(to_jsonb(h) order by id desc)
 from (select id,actor_id,revision,published_at from public.pf_cms_publication_history order by id desc limit least(100,greatest(1,p_limit))) h),'[]'::jsonb));
end $$;
revoke all on function public.pf_cms_history(text,integer) from public,anon,authenticated;
grant execute on function public.pf_cms_history(text,integer) to service_role;
commit;
