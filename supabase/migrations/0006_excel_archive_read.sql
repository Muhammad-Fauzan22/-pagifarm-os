-- Read-only access to previously reconciled staging through the authenticated Edge API.
-- No raw data is copied to runtime state; no new uploads or ledger mutations.
begin;
grant usage on schema pagifarm_import to service_role;
grant select on pagifarm_import.source_files, pagifarm_import.source_rows to service_role;
create or replace function public.pf_excel_archive_catalog()
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('sha',f.sha256,'name',f.filename,'rows',f.source_row_count,'sheets',f.sheets) order by f.filename),'[]'::jsonb)
 from pagifarm_import.source_files f
$$;
create or replace function public.pf_excel_archive_rows(p_file text,p_sheet text,p_offset integer default 0,p_limit integer default 25)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
  'total',(select count(*) from pagifarm_import.source_rows where file_sha=p_file and sheet_name=p_sheet),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('row',r.source_row,'values',r.cell_values,'formulas',r.cell_formulas) order by r.source_row)
   from (select source_row,cell_values,cell_formulas from pagifarm_import.source_rows where file_sha=p_file and sheet_name=p_sheet order by source_row offset greatest(0,p_offset) limit least(50,greatest(1,p_limit))) r),'[]'::jsonb))
$$;
revoke all on function public.pf_excel_archive_catalog() from public,anon,authenticated;
revoke all on function public.pf_excel_archive_rows(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.pf_excel_archive_catalog() to service_role;
grant execute on function public.pf_excel_archive_rows(text,text,integer,integer) to service_role;
commit;
