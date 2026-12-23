-- NOT executed automatically. Run only after a tested production frontend supports historicalSource
-- and the owner has verified the live release. Re-read runtime version before replacing the guard.
-- This guard intentionally prevents accidental publication of the review queue.
do $publish$
declare
  expected_version bigint := -1; -- replace only after verification of live release and fresh read
  source_file text := ''; -- set to reconciled source SHA-256
  batch constant text := 'monitoring_history_b02_20261218';
  expected_count bigint := -1; -- set to reconciled candidate count
  old_version bigint;
  old_payload jsonb;
  new_records jsonb;
  n bigint;
begin
  select version,payload into old_version,old_payload from public.pf_runtime_state where id=1 for update;
  if exists(select 1 from pagifarm_import.runtime_checkpoint where batch_key=batch) then
    raise exception 'Batch has already been published; verify checkpoint, do not repeat';
  end if;
  if old_version is distinct from expected_version or expected_version<0 then
    raise exception 'Verify production UI and fresh runtime version before publication';
  end if;
  select count(*), jsonb_agg(proposed_record || jsonb_build_object('createdAt',now(),'updatedAt',now())
    order by inspection_date,area_code) into n,new_records from pagifarm_import.monitoring_review
    where file_sha=source_file and disposition='candidate';
  if n<>expected_count or expected_count<1 then raise exception 'Unexpected candidate count'; end if;
  if exists (select 1 from jsonb_array_elements(new_records) c
    where not exists(select 1 from jsonb_array_elements(old_payload->'areas') a where a->>'id'=c->>'areaId')
       or exists(select 1 from jsonb_array_elements(old_payload->'monitoringLogs') m
         where m->>'id'=c->>'id' or (m->>'areaId'=c->>'areaId' and m->>'inspectionDate'=c->>'inspectionDate'))) then
    raise exception 'New area or date conflict: stop, reconcile';
  end if;
  insert into pagifarm_import.runtime_checkpoint(batch_key,original_version,original_data,metadata)
  values(batch,old_version,old_payload,jsonb_build_object('recordCount',n,'sourceFile',source_file));
  update public.pf_runtime_state set payload=jsonb_set(old_payload,'{monitoringLogs}',(old_payload->'monitoringLogs')||new_records),
    version=old_version+1,updated_at=now() where id=1 and version=old_version;
  if not found then raise exception 'Runtime changed'; end if;
end $publish$;
