import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const sql=readFileSync('supabase/migrations/0006_excel_archive_read.sql','utf8');
const api=readFileSync('server/api.mjs','utf8');
describe('Excel archive read-only contract',()=>{
 it('only permits service-role invocation using security invoker',()=>{
  expect(sql).toContain('security invoker set search_path');
  expect(sql).toContain('from public,anon,authenticated');
  expect(sql).toContain('to service_role');
  expect(sql).not.toMatch(/security definer/i);
 });
 it('blocks application archive data after owner reset; SQL private limit retained',()=>{
  expect(api).toContain("actor.role!=='OWNER'||actor.mustChangePassword");
  expect(api).toContain("result:command==='excelArchiveRows'?{total:0,rows:[]}:[]");
  expect(api).not.toContain("admin.rpc('pf_module_history'");
  expect(sql).toContain('limit least(50,greatest(1,p_limit))');
 });
 it('legacy application archive endpoint does not read raw records or write state',()=>{
  expect(api).not.toContain("admin.rpc(rpc,params);\n   if(result.error)fail('Arsip Excel");
  const readBranch=api.slice(api.indexOf("if(['moduleHistory','excelArchiveCatalog','excelArchiveRows'].includes(command))"),api.indexOf("if(command==='snapshot')"));
  expect(readBranch).not.toContain('await save(');
  expect(sql).not.toMatch(/\b(insert into|update public\.pf_runtime_state|delete from|truncate)\b/i);
 });
});
