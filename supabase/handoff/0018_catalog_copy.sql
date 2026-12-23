do $catalog$
declare rev integer; p record; a jsonb; b text; expected jsonb:='{"private-hidroponik":550000,"purnabakti-hidroponik":165000,"soy-veggie":225000}';
begin
select revision into rev from public.pf_cms_revision where id=1 for update;
if rev<>44 or exists(select from public.pf_website_publication) or (select jsonb_object_agg(id,data->'price_idr') from public.pf_cms_catalog_programs) is distinct from expected then raise exception 'Recheck CMS'; end if;
for p in select 'catalog_programs' as grp,id,data from public.pf_cms_catalog_programs union all select 'catalog_products',id,data from public.pf_cms_catalog_products where id<>'pakcoy' order by id loop
 if p.data->>'status'<>'draft' then raise exception 'Recheck draft'; end if;
 if p.grp='catalog_programs' then
 a:=p.data||jsonb_build_object('price_confirmed',true,'until_changed',true,'price_valid_until',null,'description',(p.data->>'description')||' Harga berlaku per peserta. Jadwal dikonfirmasi terpisah.','review_note','Harga katalog WhatsApp Business per peserta sesuai arahan pemilik 21 Desember 2026. Tanpa promo atau jadwal lama. Catatan sumber sebelumnya: '||(p.data->>'review_note'));
 else
 b:=case when p.id='mix-herbs-basil-mint' then 'Campuran basil dan mint hidroponik segar' else (p.data->>'name')||' hidroponik segar' end;
 a:=p.data||jsonb_build_object('description',b||' dalam kemasan '||(p.data->>'weight_grams')||' gram. Harga berlaku per kemasan.');
 end if;
 execute format('update public.%I set data=$1 where id=$2','pf_cms_'||p.grp) using a,p.id;
 rev:=rev+1;
 insert into public.pf_cms_audit(actor_id,action,group_key,record_id,revision) values('system:owner-whatsapp','save_draft',p.grp,p.id,rev);
end loop;
update public.pf_cms_revision set revision=rev,updated_by='system:owner-whatsapp',updated_at=now() where id=1;
end $catalog$;
