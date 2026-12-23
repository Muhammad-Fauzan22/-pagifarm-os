-- Execute ONLY against the isolated PagiFarm staging project.
-- All draft, publication and synthetic runtime mutations rolled back; sequences may have gaps.
-- This tests real Postgres RPC under service_role, NOT authenticated HTTP identities.
begin;
set local role service_role;
do $qa$
declare owner_id text; manager_id text; mapped_id text; wrong_id text; rev integer;
 p jsonb; row_data jsonb; oldpub jsonb; initial_version integer;
begin
 select version, payload into initial_version,row_data from public.pf_runtime_state where id=1 for update;
 select x->>'id' into owner_id from jsonb_array_elements(row_data->'staff') x where x->>'role'='OWNER' and x->>'isActive'='true' and x->>'mustChangePassword'='false' limit 1;
 select x->>'id' into manager_id from jsonb_array_elements(row_data->'staff') x where x->>'role'='MANAGER' and x->>'isActive'='true' and x->>'mustChangePassword'='false' limit 1;
 select x->>'id' into mapped_id from jsonb_array_elements(row_data->'inventoryItems') x where x->>'name' like 'QA STAGING ONLY %' and x->>'isActive'='true' and x->>'category'='HASIL_PANEN' and x->>'unit'='kg' limit 1;
 select x->>'id' into wrong_id from jsonb_array_elements(row_data->'inventoryItems') x where x->>'isActive'='true' and x->>'category'='BENIH' limit 1;
 if owner_id is null or manager_id is null or mapped_id is null or wrong_id is null or initial_version<>30 then raise exception 'Stage baseline changed; abort QA'; end if;
 select payload into oldpub from public.pf_website_publication where id=1;
 if oldpub is null or jsonb_array_length(oldpub->'catalog_products')<>0 or (select count(*) from public.pf_cms_catalog_products)<>0 then raise exception 'Unexpected catalog baseline; abort QA'; end if;
 select revision into rev from public.pf_cms_revision where id=1;
 p:=jsonb_build_object('name','QA STAGING ONLY rollback','description','Synthetic test only','image','/images/test.webp','category','sayuran-segar','unit_label','250 g','weight_grams',250,'status','ready','rights_confirmed',true,'price_confirmed',true,'price_idr',16500,'reference_price_idr',20000,'price_valid_until',to_char((now() at time zone 'Asia/Jakarta')::date+1,'YYYY-MM-DD'),'inventory_item_id',mapped_id,'review_note','QA PRIVATE INTERNAL');
 -- 1: ungranted manager read and publish denied.
 begin perform public.pf_cms_read(manager_id); raise assert_failure using message='Manager incorrectly allowed CMS read'; exception when insufficient_privilege then null; end;
 begin perform public.pf_cms_publish(manager_id,rev); raise assert_failure using message='Manager incorrectly allowed publish'; exception when insufficient_privilege then null; end;
 -- 2: missing/invalid master and stale revision denied.
 begin perform public.pf_cms_mutate(owner_id,rev,'catalog_products','qa-rollback-product',p||jsonb_build_object('inventory_item_id','qa-missing')); raise assert_failure using message='Missing mapping allowed'; exception when raise_exception then if sqlerrm<>'Item persediaan tidak aktif atau belum dipetakan' then raise; end if; end;
 begin perform public.pf_cms_mutate(owner_id,rev,'catalog_products','qa-rollback-product',p||jsonb_build_object('inventory_item_id',wrong_id)); raise assert_failure using message='Seed mapping allowed'; exception when raise_exception then if sqlerrm<>'Item persediaan tidak aktif atau belum dipetakan' then raise; end if; end;
 begin perform public.pf_cms_mutate(owner_id,rev-1,'catalog_products','qa-rollback-product',p); raise assert_failure using message='Stale revision accepted'; exception when serialization_failure then null; end;
 -- 3: mapped owner draft remains private. Publish preserves exact price and pack size, strips private fields.
 perform public.pf_cms_mutate(owner_id,rev,'catalog_products','qa-rollback-product',p);rev:=rev+1;
 if (select payload from public.pf_website_publication where id=1) is distinct from oldpub then raise assert_failure using message='Draft changed public payload'; end if;
 perform public.pf_cms_publish(owner_id,rev);
 select payload->'catalog_products'->0 into row_data from public.pf_website_publication where id=1;
 if row_data is null or row_data->>'id' is distinct from 'qa-rollback-product' or row_data->>'price_idr' is distinct from '16500' or row_data->>'reference_price_idr' is distinct from '20000' or row_data->>'weight_grams' is distinct from '250' or row_data ?| array['inventory_item_id','review_note','currentStock','stock','status','rights_confirmed'] then raise assert_failure using message='Published mapping/price/private projection mismatch'; end if;
 -- 4: master category changed after draft, publish must reject atomically.
 update public.pf_runtime_state s set payload=jsonb_set(s.payload,'{inventoryItems}',(select jsonb_agg(case when i->>'id'=mapped_id then i||jsonb_build_object('category','BENIH') else i end order by ord) from jsonb_array_elements(s.payload->'inventoryItems') with ordinality a(i,ord))) where id=1;
 begin perform public.pf_cms_publish(owner_id,rev); raise assert_failure using message='Publish allowed mapping changed after draft'; exception when raise_exception then if sqlerrm<>'Item persediaan tidak aktif atau belum dipetakan' then raise; end if; end;
 if (select payload->'catalog_products'->0 from public.pf_website_publication where id=1) is distinct from row_data then raise assert_failure using message='Rejected publish changed public snapshot'; end if;
 update public.pf_runtime_state s set payload=jsonb_set(s.payload,'{inventoryItems}',(select jsonb_agg(case when i->>'id'=mapped_id then i||jsonb_build_object('category','HASIL_PANEN') else i end order by ord) from jsonb_array_elements(s.payload->'inventoryItems') with ordinality a(i,ord))) where id=1;
 -- 5: explicitly delegated editor can save, not publish.
 update public.pf_runtime_state s set payload=jsonb_set(s.payload,'{staff}',(select jsonb_agg(case when i->>'id'=manager_id then i||jsonb_build_object('permissionOverrides',jsonb_build_object('grant',jsonb_build_array('cms.manage'),'revoke','[]'::jsonb)) else i end order by ord) from jsonb_array_elements(s.payload->'staff') with ordinality a(i,ord))) where id=1;
 perform public.pf_cms_mutate(manager_id,rev,'catalog_products','qa-rollback-product',p||jsonb_build_object('price_confirmed',false));rev:=rev+1;
 begin perform public.pf_cms_publish(manager_id,rev); raise assert_failure using message='Delegated editor incorrectly allowed publish'; exception when insufficient_privilege then null; end;
 perform public.pf_cms_publish(owner_id,rev);
 select payload->'catalog_products'->0 into row_data from public.pf_website_publication where id=1;
 if row_data->'price_idr' is distinct from 'null'::jsonb or row_data->'reference_price_idr' is distinct from 'null'::jsonb then raise assert_failure using message='Unconfirmed prices leaked'; end if;
 -- 6: expired price stripped as of WIB today.
 perform public.pf_cms_mutate(owner_id,rev,'catalog_products','qa-rollback-product',p||jsonb_build_object('price_valid_until',to_char((now() at time zone 'Asia/Jakarta')::date-1,'YYYY-MM-DD')));rev:=rev+1;
 perform public.pf_cms_publish(owner_id,rev);
 select payload->'catalog_products'->0 into row_data from public.pf_website_publication where id=1;
 if row_data->'price_idr' is distinct from 'null'::jsonb or row_data->'reference_price_idr' is distinct from 'null'::jsonb then raise assert_failure using message='Expired prices leaked'; end if;
 -- 7: archived product disappears from snapshot.
 perform public.pf_cms_mutate(owner_id,rev,'catalog_products','qa-rollback-product',p||jsonb_build_object('status','archived'));rev:=rev+1;
 perform public.pf_cms_publish(owner_id,rev);
 if jsonb_array_length((select payload->'catalog_products' from public.pf_website_publication where id=1))<>0 then raise assert_failure using message='Archived product still public'; end if;
end $qa$;
rollback;
select 'PASS seven real SQL RPC scenarios; rollback complete' as result,
 (select version from public.pf_runtime_state where id=1) as runtime_version,
 (select revision from public.pf_website_publication where id=1) as publication_revision,
 (select count(*) from public.pf_cms_catalog_products) as draft_count;
