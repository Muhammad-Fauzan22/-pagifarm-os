-- Ringkasan pagi ke HP: panen yang jatuh tempo, stok menipis, dan invoice lewat tempo. Butuh 0021_phone_push.sql.
-- Hanya membaca pf_runtime_state. Tidak mengubah data kebun, dan Edge Function pagifarm-push tidak perlu dipasang ulang.
begin;
-- Sama dengan src/domain/policies.ts; dijaga oleh scripts/qa/notifikasi-sql.mjs.
create function pagifarm_push.may(u jsonb,p text) returns boolean language sql immutable set search_path='' as $$
 select case when coalesce(u->'permissionOverrides'->'revoke' ? p,false) then false
  when coalesce(u->'permissionOverrides'->'grant' ? p,false) then true
  when u->>'role'='MANAGER' and u->>'financeDelegated'='true' and p='receivables.view' then true
  else coalesce(case p when 'harvest.view' then u->>'role' in('OWNER','MANAGER','OPERATOR','MARKETING')
   when 'inventory.view' then u->>'role' in('OWNER','MANAGER','OPERATOR','FINANCE','MARKETING')
   when 'receivables.view' then u->>'role' in('OWNER','FINANCE','MARKETING') end,false) end
$$;
-- Angka lama bisa kosong atau berupa teks. Isian yang rusak dihitung nol, supaya notifikasi lain tidak ikut berhenti.
create function pagifarm_push.num(v jsonb) returns numeric language sql immutable set search_path='' as $$
 select case when jsonb_typeof(v)='number' then (v#>>'{}')::numeric else 0 end
$$;
create function pagifarm_push.rows(p jsonb,k text) returns setof jsonb language sql immutable set search_path='' as $$
 select x from jsonb_array_elements(case when jsonb_typeof(p->k)='array' then p->k else '[]'::jsonb end) x
$$;
-- Satu pesan per orang yang punya HP terdaftar, pukul 07.00 sampai 08.59 WIB. Orang tanpa urusan apa pun tidak dikirimi.
create function pagifarm_push.digest(p_now timestamptz default now()) returns table(key text,n jsonb) language plpgsql stable set search_path='' as $$
declare s jsonb;d text:=to_char(p_now at time zone 'Asia/Jakarta','YYYY-MM-DD');h integer;l integer;i integer;names text;
begin
 if extract(hour from p_now at time zone 'Asia/Jakarta') not in(7,8) then return; end if;
 if not exists(select 1 from pagifarm_push.device v where not exists(select 1 from pagifarm_push.sent x where x.key='ringkasan-'||v.user_id||'@'||d)) then return; end if;
 select payload into s from public.pf_runtime_state where id=1;
 select count(*) into h from pagifarm_push.rows(s,'plantingCycles') c where coalesce(c->>'isArchived','')<>'true' and coalesce(c->>'status','') not in('SELESAI','GAGAL') and c->>'originalEstimatedHarvestDate'<=d;
 select count(*),(array_agg(t->>'name' order by t->>'name'))[1] into l,names from pagifarm_push.rows(s,'inventoryItems') t
  where t->>'isActive'='true' and coalesce(t->>'stockInitializationPending','')<>'true' and pagifarm_push.num(t->'currentStock')<=pagifarm_push.num(t->'minStock');
 select count(*) into i from pagifarm_push.rows(s,'invoices') v where coalesce(v->>'supersededByInvoiceId','')='' and coalesce(v->>'billingCancelled','')<>'true'
  and pagifarm_push.num(v->'originalAmountIdr')-pagifarm_push.num(v->'paidAmountIdr')-pagifarm_push.num(v->'creditAmountIdr')>0
  and case when coalesce(v->>'dpDueDate','')<>'' and pagifarm_push.num(v->'paidAmountIdr')<pagifarm_push.num(v->'dpRequiredIdr') then v->>'dpDueDate' else v->>'dueDate' end<d;
 return query select 'ringkasan-'||m.id||'@'||d,jsonb_build_object('id','ringkasan-'||d,'title','Ringkasan pagi','message',array_to_string(m.parts,'. ')||'.','targetUserId',m.id,
   'linkPath',case when cardinality(m.parts)>1 then '/' else m.link end)
  from (select u->>'id' id,array_remove(array[
     case when h>0 and pagifarm_push.may(u,'harvest.view') then h||' tanaman waktunya dipanen' end,
     case when l>0 and pagifarm_push.may(u,'inventory.view') then case when l=1 then 'Stok '||names||' menipis' else 'Stok '||l||' barang menipis' end end,
     case when i>0 and pagifarm_push.may(u,'receivables.view') then i||' invoice lewat tempo' end],null) parts,
    case when h>0 and pagifarm_push.may(u,'harvest.view') then '/realisasi-panen' when l>0 and pagifarm_push.may(u,'inventory.view') then '/persediaan' else '/piutang' end link
   from pagifarm_push.rows(s,'staff') u where u->>'isActive'='true' and exists(select 1 from pagifarm_push.device v where v.user_id=u->>'id')) m
  where cardinality(m.parts)>0 and not exists(select 1 from pagifarm_push.sent x where x.key='ringkasan-'||m.id||'@'||d);
end $$;
-- Isi due() dari 0021 dipindahkan apa adanya, lalu ditambah ringkasan. Pengirim, jadwal, dan penanda sekali kirim tetap yang lama.
alter function pagifarm_push.due() rename to due_messages;
create function pagifarm_push.due() returns table(key text,n jsonb) language sql stable set search_path='' as $$
 select key,n from pagifarm_push.due_messages() union all select key,n from pagifarm_push.digest()
$$;
revoke all on all functions in schema pagifarm_push from public, anon, authenticated, service_role;
commit;
-- Batal: begin; drop function pagifarm_push.due(); alter function pagifarm_push.due_messages() rename to due; drop function pagifarm_push.digest,pagifarm_push.rows,pagifarm_push.num,pagifarm_push.may; commit;
