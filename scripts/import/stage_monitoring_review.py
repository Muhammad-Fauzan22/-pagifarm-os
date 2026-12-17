"""Generate one transactional SQL review insert from the offline dry run.
No operational columns are exported; values are reconstructed from the already-staged source.
Run only with the private review table installed, as a privileged database operator.
"""
import argparse
import json
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('review_json',type=Path); p.add_argument('output_sql',type=Path)
a=p.parse_args()
payload=json.loads(a.review_json.read_text())
refs=[{'f':r['source']['fileSha'],'s':r['source']['sheet'],'r':r['source']['row'],'d':r['date'],'a':r['areaCode'],'q':r['status'],'i':r.get('record',{}).get('id')} for r in payload['rows']]
j=json.dumps(refs,ensure_ascii=False,separators=(',',':')).replace("'","''")
# Every source identity must exist, and its date/code must still match.
sql="""do $review$
declare
  refs jsonb := '__REFS__'::jsonb;
  expected_count int := jsonb_array_length(refs);
  found_count int;
begin
  if exists (select 1 from jsonb_to_recordset(refs) t(f text,s text,r integer,d date,a text,q text,i text)
       left join pagifarm_import.source_rows x on x.file_sha=t.f and x.sheet_name=t.s and x.source_row=t.r
       where x.file_sha is null or left(x.cell_values->>'2',10) is distinct from t.d::text
       or upper(btrim(coalesce(x.cell_values->>'3',''))) is distinct from t.a) then
    raise exception 'Source identity/date/area changed';
  end if;
  if exists (select 1 from jsonb_to_recordset(refs) t(f text,s text,r integer,d date,a text,q text,i text)
       join pagifarm_import.monitoring_review m on m.file_sha=t.f and m.sheet_name=t.s and m.source_row=t.r
       where m.disposition is distinct from t.q or m.inspection_date is distinct from t.d
         or m.area_code is distinct from t.a or m.proposed_record->>'id' is distinct from t.i) then
    raise exception 'Conflicting prior review; no overwrite';
  end if;
  insert into pagifarm_import.monitoring_review(file_sha,sheet_name,source_row,inspection_date,area_code,disposition,proposed_record)
  select t.f,t.s,t.r,t.d,t.a,t.q,
    case when t.q='candidate' then jsonb_build_object(
      'id',t.i,'inspectionDate',t.d,'inspectionTime','','shift','TIDAK_TERCATAT',
      'areaId','area-'||lower(t.a),'employeeId','','ph',nullif(replace(btrim(v->>'8'),',','.'),'')::numeric,
      'ppm',nullif(replace(btrim(v->>'7'),',','.'),'')::numeric,
      'ec',null,'waterTempC',null,'ambientTempC',null,'humidityPct',null,'waterLevel',null,
      'pumpCondition','TIDAK_TERCATAT','waterCirculation','TIDAK_TERCATAT','gullyCleanliness','TIDAK_TERCATAT',
      'areaCleanliness','TIDAK_TERCATAT','plantCondition',case when lower(btrim(v->>'12'))='sehat' then 'SEHAT' else 'TIDAK_TERCATAT' end,
      'notes',case when t.s='OKTOBER ' then '' else btrim(coalesce(v->>'14','')) end,
      'pestObservation',btrim(coalesce(v->>'13','')),
      'syncStatus','SYNCED','historicalSource',jsonb_build_object(
      'fileSha',t.f,'sheet',t.s,'row',t.r,'crop',btrim(coalesce(v->>'4','')),
      'plantConditionRaw',btrim(coalesce(v->>'12','')),
      'abMixMl',nullif(replace(btrim(v->>'9'),',','.'),'')::numeric,
      'ppmAfter',nullif(replace(btrim(v->>'10'),',','.'),'')::numeric,
      'phAfter',nullif(replace(btrim(v->>'11'),',','.'),'')::numeric)) end
    from jsonb_to_recordset(refs) t(f text,s text,r integer,d date,a text,q text,i text)
    join pagifarm_import.source_rows x on x.file_sha=t.f and x.sheet_name=t.s and x.source_row=t.r
    cross join lateral (select x.cell_values as v) vsrc
    on conflict(file_sha,sheet_name,source_row) do nothing;
  select count(*) into found_count from pagifarm_import.monitoring_review m
    join jsonb_to_recordset(refs) t(f text,s text,r integer) on m.file_sha=t.f and m.sheet_name=t.s and m.source_row=t.r;
  if found_count <> expected_count then raise exception 'Review count mismatch'; end if;
end $review$;
"""
a.output_sql.write_text(sql.replace('__REFS__', j))
print('SQL bytes',a.output_sql.stat().st_size,'rows',len(refs))
