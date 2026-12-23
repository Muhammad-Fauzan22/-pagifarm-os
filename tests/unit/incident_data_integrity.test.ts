import { describe, it, expect } from 'vitest';
import { incidentSchema } from '../../src/domain/validation';
const form={areaId:'area-1',category:'OPERASIONAL',title:'Gejala layu',description:'Daun terlihat layu',riskLevel:'SEDANG',responsibleId:'staff-1'};
describe('incident actual data',()=>{
 it('preserves unknown counts versus observed zero',()=>{expect(incidentSchema.parse({...form,affectedPlants:''}).affectedPlants).toBeNull();expect(incidentSchema.parse({...form,affectedPlants:null}).affectedPlants).toBeNull();expect(incidentSchema.parse({...form,affectedPlants:'0'}).affectedPlants).toBe(0);expect(incidentSchema.parse({...form,affectedPlants:'12'}).affectedPlants).toBe(12)});
 it('rejects invalid counts and dates',()=>{for(const n of ['-1','2.5','abc',' ',true,NaN])expect(incidentSchema.safeParse({...form,affectedPlants:n}).success).toBe(false);expect(incidentSchema.safeParse({...form,deadlineDate:'2026-02-30'}).success).toBe(false);expect(incidentSchema.safeParse({...form,deadlineDate:'2026-12-22'}).success).toBe(true)});
});
