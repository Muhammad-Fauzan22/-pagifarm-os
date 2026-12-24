-- Isi halaman dan artikel website bisa disunting, dan produk siap terbit tidak lagi wajib terhubung ke persediaan.
-- Sebabnya: persediaan aplikasi dikosongkan 20 Desember 2026, sehingga setiap penerbitan ditolak.
-- Aman untuk aplikasi versi lama: hanya menambah tabel, grup, dan satu fungsi baca. Aman dijalankan ulang.
begin;
create table if not exists public.pf_cms_pages(
 id text primary key check (id in ('home','shop','programs','partners','farm','guides','about','contact')),
 data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text)<=60000));
create table if not exists public.pf_cms_articles(
 id text primary key check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(id)<=100),
 data jsonb not null check (jsonb_typeof(data)='object' and octet_length(data::text)<=60000));
alter table public.pf_cms_pages enable row level security;
alter table public.pf_cms_articles enable row level security;
revoke all on public.pf_cms_pages,public.pf_cms_articles from public,anon,authenticated;
grant select,insert,update,delete on public.pf_cms_pages,public.pf_cms_articles to service_role;

create or replace function public.pf_cms_read(p_actor text) returns jsonb language plpgsql set search_path to '' as $$
declare v_revision integer; v_pub record; v_groups jsonb:='{}'; v_rows jsonb; g text;
begin
 perform public.pf_cms_check_actor(p_actor,false);
 select revision into v_revision from public.pf_cms_revision where id=1 for share;
 select revision,published_at into v_pub from public.pf_website_publication where id=1;
 foreach g in array array['site_settings','site_strings','page_sections','content_posts','content_placements','catalog_products','catalog_programs','pages','articles'] loop
  execute format('select coalesce(jsonb_agg(jsonb_build_object(''id'',id,''data'',data) order by id),''[]''::jsonb) from public.%I','pf_cms_'||g) into v_rows;
  v_groups:=v_groups||jsonb_build_object(g,v_rows);
 end loop;
 return jsonb_build_object('revision',v_revision,'published_revision',v_pub.revision,'published_at',v_pub.published_at,'groups',v_groups,
 'catalog_inventory',coalesce((select jsonb_agg(jsonb_build_object('id',i->>'id','name',i->>'name','sku',i->>'sku','unit',i->>'unit') order by i->>'name')
  from public.pf_runtime_state s cross join lateral jsonb_array_elements(s.payload->'inventoryItems') i where s.id=1 and i->>'isActive'='true'),'[]'::jsonb));
end $$;

create or replace function public.pf_cms_mutate(p_actor text,p_expected integer,p_group text,p_id text,p_data jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare v_revision integer; v_table text;
begin
 perform public.pf_cms_check_actor(p_actor,false);
 if p_group not in ('site_settings','site_strings','page_sections','content_posts','content_placements','catalog_products','catalog_programs','pages','articles') then raise exception 'Grup tidak valid'; end if;
 if p_id !~ '^[a-zA-Z0-9._:-]{1,100}$' then raise exception 'ID tidak valid'; end if;
 select revision into v_revision from public.pf_cms_revision where id=1 for update;
 if v_revision<>p_expected then raise exception 'Revisi CMS berubah' using errcode='40001'; end if;
 v_table:='pf_cms_'||p_group;
 if p_data is null then
  if p_group='content_posts' then delete from public.pf_cms_content_placements where data->>'content_id'=p_id; end if;
  execute format('delete from public.%I where id=$1',v_table) using p_id;
 else
  if p_group='content_placements' and not exists(select 1 from public.pf_cms_content_posts where id=p_data->>'content_id') then raise exception 'Konten tidak ditemukan'; end if;
  execute format('insert into public.%I(id,data) values($1,$2) on conflict(id) do update set data=excluded.data',v_table) using p_id,p_data;
 end if;
 update public.pf_cms_revision set revision=revision+1,updated_by=p_actor,updated_at=now() where id=1;
 insert into public.pf_cms_audit(actor_id,action,group_key,record_id,revision)
 values(p_actor,case when p_data is null then 'delete_draft' else 'save_draft' end,p_group,p_id,v_revision+1);
 return public.pf_cms_read(p_actor);
end $$;

-- Harga hanya ikut terbit bila sudah diperiksa dan masih berlaku (WIB). Catatan dan tautan internal dibuang.
create or replace function public.pf_cms_offer(p_id text,p jsonb) returns jsonb language sql stable set search_path to '' as $$
 select (p-'status'-'rights_confirmed'-'inventory_item_id'-'review_note')||jsonb_build_object('id',p_id,
  'price_idr',case when v.ok then p->'price_idr' else 'null'::jsonb end,
  'reference_price_idr',case when v.ok and coalesce(p->>'until_changed','false')<>'true' then p->'reference_price_idr' else 'null'::jsonb end)
 from (select coalesce(p->>'price_confirmed'='true' and ((p->>'until_changed'='true' and p->>'price_valid_until' is null)
  or p->>'price_valid_until'>=to_char(now() at time zone 'Asia/Jakarta','YYYY-MM-DD')),false) ok) v
$$;
revoke all on function public.pf_cms_offer(text,jsonb) from public,anon,authenticated;
grant execute on function public.pf_cms_offer(text,jsonb) to service_role;

create or replace function public.pf_cms_publish(p_actor text,p_expected integer) returns jsonb language plpgsql set search_path to '' as $$
declare v_revision integer; v_payload jsonb;
begin
 perform public.pf_cms_check_actor(p_actor,true);
 select revision into v_revision from public.pf_cms_revision where id=1 for update;
 if v_revision<>p_expected then raise exception 'Revisi CMS berubah' using errcode='40001'; end if;
 select jsonb_build_object(
 'schema_version',1,
 'settings',coalesce((select data from public.pf_cms_site_settings where id='global'),'{}'::jsonb),
 'strings',coalesce((select jsonb_object_agg(id,data->>'value') from public.pf_cms_site_strings),'{}'::jsonb),
 'sections',coalesce((select jsonb_agg(data order by id) from public.pf_cms_page_sections),'[]'::jsonb),
 'posts',coalesce((select jsonb_agg((p.data-'status'-'rights_confirmed')||jsonb_build_object('id',p.id,'status','published','media_type','video','tags','[]'::jsonb) order by p.id)
  from public.pf_cms_content_posts p where p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'
  and exists(select 1 from public.pf_cms_content_placements x where x.data->>'content_id'=p.id and x.data->>'is_active'='true')),'[]'::jsonb),
 'catalog_products',coalesce((select jsonb_agg(public.pf_cms_offer(p.id,p.data) order by p.id)
  from public.pf_cms_catalog_products p where p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'),'[]'::jsonb),
 'catalog_programs',coalesce((select jsonb_agg(public.pf_cms_offer(p.id,p.data) order by p.id)
  from public.pf_cms_catalog_programs p where p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'),'[]'::jsonb),
 'placements',coalesce((select jsonb_agg(x.data||jsonb_build_object('id',x.id) order by (x.data->>'sort_order')::integer,x.id)
  from public.pf_cms_content_placements x join public.pf_cms_content_posts p on p.id=x.data->>'content_id'
  where x.data->>'is_active'='true' and p.data->>'status'='ready' and p.data->>'rights_confirmed'='true'),'[]'::jsonb)
 ) into v_payload;
 -- Halaman atau artikel yang belum pernah disimpan memakai isi bawaan website. Bagian tersembunyi tidak ikut keluar.
 if exists(select 1 from public.pf_cms_pages) then
  v_payload:=v_payload||jsonb_build_object('pages',(select jsonb_object_agg(id,jsonb_set(data,'{sections}',
   coalesce((select jsonb_agg(s-'hidden' order by n) from jsonb_array_elements(data->'sections') with ordinality t(s,n) where coalesce(s->>'hidden','false')<>'true'),'[]'::jsonb)))
   from public.pf_cms_pages));
 end if;
 if exists(select 1 from public.pf_cms_articles) then
  v_payload:=v_payload||jsonb_build_object('articles',coalesce((select jsonb_agg((data-'status')||jsonb_build_object('id',id) order by (data->>'sort_order')::integer,id)
   from public.pf_cms_articles where data->>'status'='ready'),'[]'::jsonb));
 end if;
 insert into public.pf_website_publication(id,revision,published_at,payload) values(1,v_revision,now(),v_payload)
 on conflict(id) do update set revision=excluded.revision,published_at=excluded.published_at,payload=excluded.payload;
 insert into public.pf_cms_publication_history(actor_id,revision,payload) values(p_actor,v_revision,v_payload);
 insert into public.pf_cms_audit(actor_id,action,revision) values(p_actor,'publish',v_revision);
 return public.pf_cms_read(p_actor);
end $$;

-- Isi satu versi terbit lama, supaya Pemilik bisa mengembalikan halaman tertentu sebagai draf.
create or replace function public.pf_cms_version(p_actor text,p_id bigint) returns jsonb language plpgsql set search_path to '' as $$
declare v jsonb;
begin
 perform public.pf_cms_check_actor(p_actor,true);
 select jsonb_build_object('id',id,'revision',revision,'published_at',published_at,'payload',payload) into v from public.pf_cms_publication_history where id=p_id;
 if v is null then raise exception 'Versi tidak ditemukan'; end if;
 return v;
end $$;
revoke all on function public.pf_cms_version(text,bigint) from public,anon,authenticated;
grant execute on function public.pf_cms_version(text,bigint) to service_role;
-- Beberapa perubahan sekaligus: semuanya tersimpan, atau tidak sama sekali.
create or replace function public.pf_cms_save(p_actor text,p_expected integer,p_changes jsonb) returns jsonb language plpgsql set search_path to '' as $$
declare c record; v_revision integer:=p_expected;
begin
 perform public.pf_cms_check_actor(p_actor,false);
 if jsonb_typeof(p_changes)<>'array' or jsonb_array_length(p_changes) not between 1 and 60 then raise exception 'Perubahan tidak valid'; end if;
 for c in select x from jsonb_array_elements(p_changes) with ordinality t(x,n) order by n loop
  perform public.pf_cms_mutate(p_actor,v_revision,c.x->>'group',c.x->>'id',nullif(c.x->'data','null'::jsonb));
  v_revision:=v_revision+1;
 end loop;
 return public.pf_cms_read(p_actor);
end $$;
revoke all on function public.pf_cms_save(text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.pf_cms_save(text,integer,jsonb) to service_role;
commit;
