-- Explicit owner instruction 2026-12-20: wipe all old and new operational data,
-- including master-data rows, preserving Auth and staff identities/roles.
-- Private original backup retained for recovery, never served in operational UI.
-- CAS guard must match verified backup; if user writes after backup, abort.
do $reset$
declare
 old_version integer; old_data jsonb; next_data jsonb; stamp timestamptz:=now();
 batch constant text:='owner_reset_operational_20261220_v51';
 begin
 select version,payload into old_version,old_data from public.pf_runtime_state where id=1 for update;
 if old_version<>51 or md5(old_data::text)<>'18b6bf58c8a70a14274f40c025fc3686' then raise exception 'Runtime changed; renew backup and audit before reset'; end if;
 if not exists(select 1 from pagifarm_import.runtime_checkpoint c where c.batch_key=batch and c.original_version=old_version and c.original_data=old_data) then raise exception 'Verified backup required'; end if;
 if jsonb_typeof(old_data->'staff')<>'array' or jsonb_array_length(old_data->'staff')<>2 then raise exception 'Unexpected staff profile count'; end if;
 if (select count(*) from auth.users)<>2 or exists(select 1 from jsonb_array_elements(old_data->'staff') s where not exists(select 1 from auth.users u where u.id::text=s->>'id')) then raise exception 'Auth mismatch'; end if;
 -- Intentionally no demo rows. Only default software configuration + staff.
 select jsonb_object_agg(k,'[]'::jsonb) into next_data from jsonb_each(old_data) e(k,v);
 next_data:=next_data||jsonb_build_object('staff',old_data->'staff','settings',jsonb_build_array(jsonb_build_object(
 'id','default','farmName','PagiFarm Bogor','farmLocation','Bogor, Jawa Barat, Indonesia',
 'approachingHarvestDays',3,'defaultSurvivalPct',92,'defaultLossPct',5,
 'monitoringPhMin',5.5,'monitoringPhMax',6.5,'monitoringPpmMin',800,'monitoringPpmMax',1200,'monitoringTempMax',29,
 'updatedAt',stamp)));
 update public.pf_runtime_state set payload=next_data,version=old_version+1,updated_at=stamp where id=1 and version=old_version;
 if not found then raise exception 'Concurrent write; reset aborted'; end if;
 if (select payload->'staff' from public.pf_runtime_state where id=1)<>old_data->'staff' then raise exception 'Account profile changed; rollback'; end if;
 end $reset$;
