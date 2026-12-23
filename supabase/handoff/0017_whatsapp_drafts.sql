do $prices$
declare d jsonb; v integer; rev integer; p record; item text; newitems jsonb:='[]'; expected jsonb:='{"selada-romaine":16500,"kale-nero":17500,"mix-herbs-basil-mint":10000,"pakcoy":10000,"kale-curly":17500,"selada-keriting-merah":16500,"bayam-merah":10000,"bayam-hijau":10000,"selada-keriting-hijau":16000}';
begin
select version,payload into v,d from public.pf_runtime_state where id=1 for update;
select revision into rev from public.pf_cms_revision where id=1 for update;
if rev<>34 or exists(select from public.pf_website_publication) or (select jsonb_object_agg(id,data->'price_idr') from public.pf_cms_catalog_products) is distinct from expected then raise exception 'Periksa katalog yang berubah';end if;
if exists(select from jsonb_array_elements(d->'inventoryItems') x where x->>'category'='HASIL_PANEN' or x->>'sku' like 'PF-FRESH-%') then raise exception 'Periksa item yang sudah ada';end if;
for p in select id,data from public.pf_cms_catalog_products order by id loop
 if p.data->>'status'<>'draft' or (p.data->>'weight_grams')::int is distinct from (case when p.id='mix-herbs-basil-mint' then 100 else 250 end) then raise exception 'Katalog berubah'; end if;
 item:=gen_random_uuid()::text;
 newitems:=newitems||jsonb_build_array(jsonb_build_object('id',item,'sku','PF-FRESH-'||upper(p.id),'name',p.data->>'name','category','HASIL_PANEN','unit','gram','notes','Master hasil panen untuk katalog. Stok menunggu hitung fisik.','isActive',true,'minStock',0,'currentStock',0,'openingBalance',0,'stockInitializationPending',true,'purchasePriceIdr',null,'storageLocation','','createdAt',now(),'updatedAt',now()));
 update public.pf_cms_catalog_products set data=p.data||jsonb_build_object('inventory_item_id',item,'price_confirmed',true,'until_changed',true,'price_valid_until',null,'review_note','Harga katalog WhatsApp Business dikonfirmasi pemilik 21 Desember 2026 per kemasan. Harga pembanding hanya referensi. Hak gambar dan ketersediaan perlu diperiksa.') where id=p.id;
 rev:=rev+1;
 insert into public.pf_cms_audit(actor_id,action,group_key,record_id,revision) values('system:owner-whatsapp','save_draft','catalog_products',p.id,rev);
end loop;
update public.pf_cms_revision set revision=rev,updated_by='system:owner-whatsapp',updated_at=now() where id=1;
update public.pf_runtime_state set version=v+1,updated_at=now(),payload=d||jsonb_build_object('inventoryItems',(d->'inventoryItems')||newitems,'auditLogs',d->'auditLogs'||jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'actorId','system','actorName','Sistem atas izin pemilik','actorRole','OWNER','action','CATALOG_MAPPING','entityType','inventory','entityId','1','summary','9 master hasil panen dalam gram untuk katalog. Tidak ada mutasi stok atau biaya.','createdAt',now()))) where id=1 and version=v;
end $prices$;
