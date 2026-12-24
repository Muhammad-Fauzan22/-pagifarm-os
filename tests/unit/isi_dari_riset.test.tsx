import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {db} from '@/repositories/local/db';
import {SafeLimits} from '@/features/monitoring/SafeLimits';
import {WaterSopEditor} from '@/features/monitoring/WaterSopEditor';
import {RESEARCH_SOP,researchFor,stillResearch} from '@/domain/researchLimits';
import {SOP_MAX,readSop} from '@/domain/waterSop';
import {cropLimitsSchema} from '@/domain/validation';
import type {CropVariety} from '@/types/entities';
const app=vi.hoisted(()=>({currentUser:{id:'o',role:'OWNER',isActive:true},can:()=>true,notify:vi.fn()}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
const crop=(o:object={})=>({id:'c',cropName:'Selada',varietyName:'Romaine',phMin:null,phMax:null,ppmMin:null,ppmMax:null,updatedAt:'x',...o}) as CropVariety;
beforeEach(async()=>{for(const t of db.tables)await t.clear();});afterEach(()=>{cleanup();vi.clearAllMocks();});
it('angka mengikuti skala alat, dan kale serta mint tidak ditebak',()=>{
 expect(researchFor(crop(),500)!.limits).toEqual({phMin:5.5,phMax:6.5,ppmMin:600,ppmMax:900});expect(researchFor(crop(),700)!.limits).toMatchObject({ppmMin:840,ppmMax:1260});expect(researchFor(crop(),null)!.limits).toMatchObject({ppmMin:null,ppmMax:null});
 for(const n of ['Pakcoy','Pak Choy','Pakchoy','Bok Choy'])expect(researchFor(crop({cropName:n,varietyName:n}),500)?.limits).toEqual({phMin:5.5,phMax:7,ppmMin:750,ppmMax:1250});
 for(const n of ['Bayam','Kangkung','Basil'])for(const s of [500,700] as const)expect(cropLimitsSchema.safeParse(researchFor(crop({cropName:n,varietyName:n}),s)!.limits).success).toBe(true);
 for(const n of ['Kale','Mint','Sawi'])expect(researchFor(crop({cropName:n,varietyName:n}),500)).toBeNull();
 expect([crop(),crop({phMin:5.5,phMax:6.5}),crop({phMin:5.5,phMax:6.5,ppmMin:840,ppmMax:1260}),crop({phMin:5.6,phMax:6.5})].map(stillResearch)).toEqual([false,true,true,false]);
 expect(Object.values(RESEARCH_SOP).every(t=>t.length<=SOP_MAX&&!/\d+ ?ml/i.test(t))).toBe(true);
});
it('hanya kotak kosong yang terisi, dan baru tersimpan setelah ditekan Simpan',async()=>{
 await db.crops.add(crop({phMin:5.8}));render(<SafeLimits crops={[crop({phMin:5.8})]}/>);fireEvent.click(screen.getByRole('button',{name:/batas aman/}));fireEvent.click(screen.getByRole('button',{name:'Skala 700'}));
 const box=(l:string)=>(screen.getByLabelText(l) as HTMLInputElement).value;expect([box('pH terendah'),box('pH tertinggi'),box('PPM terendah'),box('PPM tertinggi')]).toEqual(['5,8','6,5','840','1260']);expect(screen.getByRole('status').textContent).toMatch(/sementara dari riset/);
 expect((await db.crops.get('c'))!.phMax).toBeNull();fireEvent.click(screen.getByRole('button',{name:'Simpan batas'}));await waitFor(async()=>expect(await db.crops.get('c')).toMatchObject({phMin:5.8,phMax:6.5,ppmMin:840,ppmMax:1260}));
});
it('langkah kebun yang sudah ditulis tidak ditimpa langkah dari riset',async()=>{
 await db.settings.add({id:'s',pageGuides:{'langkah-air':{pageKey:'langkah-air',title:'x',summary:'',fieldTips:['phTinggi: Panggil Pak Budi']}}} as never);render(<WaterSopEditor/>);
 fireEvent.click(await screen.findByRole('button',{name:'Ubah langkah'}));fireEvent.click(screen.getByRole('button',{name:'Isi dari riset'}));fireEvent.click(screen.getByRole('button',{name:'Simpan langkah'}));
 await waitFor(async()=>expect(readSop((await db.settings.get('s'))!.pageGuides)).toEqual({...RESEARCH_SOP,phTinggi:'Panggil Pak Budi'}));expect(await screen.findAllByText('(sementara, dari riset)')).toHaveLength(3);
});
