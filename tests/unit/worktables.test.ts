import {describe,it,expect} from 'vitest';
import {parseWorkrow,updateWorktable,visibleWorktables} from '@/domain/worktables';
const id='de305d54-75b4-431b-adb2-eb6b9e546014';
const input={group:'payroll',id,expectedUpdatedAt:null,values:{worker:'QA only',weeklyRateIdr:500,weeks:2,bonusIdr:0},archive:false};
describe('editable cloud worktables',()=>{
 it('starts empty, creates, edits and archives a single row with version checks',()=>{
 const first=updateWorktable({},input,'v1');expect(first.payroll?.length).toBe(1);
 expect(()=>updateWorktable(first,input,'v2')).toThrow('Data telah berubah');
 const second=updateWorktable(first,{...input,expectedUpdatedAt:'v1',values:{...input.values,weeks:3}},'v2');expect(second.payroll?.[0].values.weeks).toBe(3);
 const third=updateWorktable(second,{...input,expectedUpdatedAt:'v2',archive:true,values:{}},'v3');expect(third.payroll?.[0].archivedAt).toBe('v3');
 expect(visibleWorktables(third,()=>true).payroll).toEqual([]);
 });
 it('validates exact fields, integer IDR, nonnegative and group allowlist',()=>{
 expect(()=>parseWorkrow({...input,values:{...input.values,bonusIdr:0.1}})).toThrow();
 expect(()=>parseWorkrow({...input,values:{...input.values,weeklyRateIdr:-1}})).toThrow();
 expect(()=>parseWorkrow({...input,values:{...input.values,unknown:'x'}})).toThrow();
 expect(()=>parseWorkrow({...input,group:'__proto__'})).toThrow();
 });
 it('never exposes worktables outside read permission',()=>{
 const data=updateWorktable({},input,'v1');expect(visibleWorktables(data,p=>p==='inventory.view')).toEqual({});
 expect(visibleWorktables(data,p=>p==='finance.view').payroll?.length).toBe(1);
 });
});
