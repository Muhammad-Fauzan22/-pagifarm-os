-- Owner authorized selective restoration, not a rollback/reset. Non-destructive, no new backup.
-- Only master areas/crops/customers/supplier, source-backed inventory, training history and audit.
-- Do not restore actual operational, finance, ledger, transaction, or historical workbook projections.
do $restore$
declare
 v integer; old_data jsonb; original jsonb; next_data jsonb; stamp timestamptz:=now();
 areas jsonb; crops jsonb; inventory jsonb; customers jsonb; suppliers jsonb; history jsonb;
 owner_id text; master_count integer;
begin
 select version,payload into v,old_data from public.pf_runtime_state where id=1 for update;
 if v is null or v<>52 or exists(select 1 from jsonb_each(old_data) t(k,x) where k not in ('settings','staff') and jsonb_typeof(x)='array' and jsonb_array_length(x)<>0) then raise exception 'Data berubah sejak reset; jangan menimpa data pengguna'; end if;
 select original_data into original from pagifarm_import.runtime_checkpoint where batch_key='owner_reset_operational_20261220_v51' and original_version=51;
 if original is null or md5(original::text)<>'18b6bf58c8a70a14274f40c025fc3686' then raise exception 'Checkpoint sumber tidak cocok'; end if;
 if jsonb_array_length(old_data->'staff')<>2 or (select count(*) from auth.users)<>2 or exists(select 1 from jsonb_array_elements(old_data->'staff') s where not exists(select 1 from auth.users u where u.id::text=s->>'id')) then raise exception 'Akun tidak cocok'; end if;
 select s->>'id' into owner_id from jsonb_array_elements(old_data->'staff') s where s->>'role'='OWNER';
 if owner_id is null then raise exception 'Owner tidak ditemukan'; end if;
 select jsonb_agg(a||jsonb_build_object('occupiedHoles',0,'verificationStatus',case when a->>'code'~'^C[3-8]$' then 'provisional' else a->>'verificationStatus' end,'updatedAt',stamp,'operationalStatus',case when a->>'code'~'^C[3-8]$' or a->>'verificationStatus'<>'verified' then 'unverified' when a->>'areaFunction'='nursery' then 'nursery' else 'empty' end) order by a->>'code') into areas from jsonb_array_elements(original->'areas') a where a->>'code'~'^[A-F][0-9]+$';
 if coalesce(jsonb_array_length(areas),0)<>54 or (select count(distinct a->>'code') from jsonb_array_elements(areas) a)<>54 then raise exception 'Master denah tidak lengkap'; end if;
 select jsonb_agg(a||jsonb_build_object('updatedAt',stamp)) into crops from jsonb_array_elements(original->'crops') a;
 select coalesce(jsonb_agg(a||jsonb_build_object('updatedAt',stamp)),'[]') into customers from jsonb_array_elements(original->'customers') a where exists(select 1 from pagifarm_import.module_datasets d cross join lateral jsonb_array_elements(d.dataset->'rows') r where d.module='sales' and lower(trim(r->'values'->>(case when d.code='vegetables' then 2 else 3 end)))=lower(trim(a->>'name')));
 suppliers:=old_data->'suppliers';
 -- Reuse only seven source-backed legacy inventory IDs. Demo and unrelated test rows excluded.
 -- Remaining catalog rows are parsed directly from the previously reviewed private master dataset.
 with source as (
  select code,r,r->'values' val,(r->>'row')::int rn
  from pagifarm_import.module_datasets m cross join lateral jsonb_array_elements(m.dataset->'rows') r
  where m.module='inventory' and m.code in ('nutrient','farm','seed','rock','sanitation')
 ), named as (
  select *,trim(case when code in ('nutrient','sanitation') then val->>1 when code='seed' then concat_ws(' ', 'Benih',val->>0,nullif(val->>1,'')) when code='rock' then 'Rockwool '||(val->>0) else val->>0 end) item_name,
   lower(trim(case when code in ('nutrient','sanitation','seed') then val->>3 when code='farm' then val->>2 else val->>1 end)) raw_unit,
   case when code='nutrient' and trim(val->>0)='Nutrisi A' then 'NUTRISI_A' when code='nutrient' and trim(val->>0)='Nutrisi B' then 'NUTRISI_B'
    when code='nutrient' and lower(trim(val->>0))='sanitasi' then 'KEBERSIHAN'
    when code='nutrient' then 'BAHAN_PERAWATAN' when code='sanitation' then 'KEBERSIHAN' when code='seed' then 'BENIH' when code='rock' then 'ROCKWOOL'
    when code='farm' and lower(trim(val->>0))='netpot' then 'NET_POT' when code='farm' and (lower(trim(val->>0)) like 'botol%' or lower(trim(val->>0)) like 'tutup%' or lower(trim(val->>0))='buble warp') then 'KEMASAN' else 'PERALATAN' end cat
  from source where code<>'nutrient' or rn between 2 and 34
 ), valid as (
  select *,case raw_unit when 'l' then 'liter' when 'unit' then 'pcs' else raw_unit end unit
  from named where item_name is not null and length(item_name) between 2 and 120 and raw_unit in ('gram','kg','ml','l','liter','pcs','unit','pack','lembar','botol','roll','slab')
 ), dedup as (
  select distinct on (lower(item_name),unit) * from valid order by lower(item_name),unit,rn
 ), old_match as (
  select d.*,o.a prior from dedup d left join lateral (select a from jsonb_array_elements(original->'inventoryItems') a where a->>'sku'=('NTR-IMP-'||lpad(d.rn::text,3,'0')) and d.code='nutrient' and lower(trim(a->>'name'))=lower(d.item_name) limit 1) o on true
 ), rows as (
  select jsonb_build_object('id',coalesce(prior->>'id',gen_random_uuid()::text),'sku',coalesce(prior->>'sku','REF-'||upper(code)||'-'||lpad(rn::text,3,'0')),'name',item_name,'category',cat,'unit',unit,'openingBalance',0,'currentStock',0,'stockInitializationPending',true,'minStock',0,'purchasePriceIdr',0,'storageLocation',coalesce(prior->>'storageLocation',''),'notes','Referensi master dari '||(r->>'file')||' / '||(r->>'source')||' baris '||rn||'. Saldo, harga dan batas minimum belum dikonfirmasi.','isActive',true,'createdAt',coalesce(prior->>'createdAt',stamp::text),'updatedAt',stamp) entry from old_match
 )
 select jsonb_agg(entry order by entry->>'sku') into inventory from rows;
 if coalesce(jsonb_array_length(inventory),0)<30 or (select count(distinct x->>'sku') from jsonb_array_elements(inventory) x)<>jsonb_array_length(inventory) then raise exception 'Master stok tidak valid'; end if;
 -- 13 source rows, one duplicate exact transaction/profile. Keep 12 unique documentation records.
 with source as (
  select r, r->'values' val from pagifarm_import.module_datasets m cross join lateral jsonb_array_elements(m.dataset->'rows') r where m.module='training' and m.code='actual'
 ), unique_source as (
  select distinct on (val->>1) * from source where nullif(trim(val->>1),'') is not null order by val->>1,(r->>'row')::int
 )
 select jsonb_agg(jsonb_build_object('id',gen_random_uuid()::text,'title',trim(val->>2),'eventDate',val->>0,'participants',(val->>4)::int,'revenueIdr',0,'expenseIdr',0,'teamFeeIdr',0,'marketingBudgetIdr',0,'primarySharePct',0,'updatedAt',stamp,'historicalReference',jsonb_build_object('source',(r->>'file')||' / '||(r->>'source'),'row',(r->>'row')::int,'organization',coalesce(val->>3,''))) order by val->>0) into history from unique_source
 where (val->>0)~'^\d{4}-\d{2}-\d{2}$' and (val->>0)::date<='2026-12-20'::date and length(trim(val->>2)) between 1 and 120 and jsonb_typeof(val->4)='number' and (val->>4)::int between 0 and 100000;
 if coalesce(jsonb_array_length(history),0)<>12 then raise exception 'Riwayat pelatihan tidak cocok'; end if;
 master_count:=jsonb_array_length(areas)+jsonb_array_length(crops)+jsonb_array_length(customers)+jsonb_array_length(suppliers)+jsonb_array_length(inventory)+jsonb_array_length(history);
 next_data:=old_data||jsonb_build_object('areas',areas,'crops',crops,'customers',customers,'suppliers',suppliers,'inventoryItems',inventory,'trainingEvents',history,'auditLogs',jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,'actorId','system','actorName','Pemulihan sistem atas permintaan pemilik','actorRole','OWNER','action','RESTORE_MASTER','entityType','runtime','entityId','1','summary','Pemulihan master dan dokumentasi terpilih atas arahan pemilik; tanpa transaksi lama ('||master_count||' baris).','createdAt',stamp)));
 if next_data->'staff'<>old_data->'staff' or next_data->'settings'<>old_data->'settings' or exists(select 1 from jsonb_each(next_data) e(k,x) where k not in ('areas','crops','customers','suppliers','inventoryItems','trainingEvents','auditLogs','staff','settings') and jsonb_typeof(x)='array' and jsonb_array_length(x)>0) then raise exception 'Pemulihan melanggar batas'; end if;
 update public.pf_runtime_state set payload=next_data,version=v+1,updated_at=stamp where id=1 and version=v;
 if not found then raise exception 'Konflik perubahan'; end if;
end $restore$;
