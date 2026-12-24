import 'fake-indexeddb/auto';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/repositories/local/db';
import {SafeLimits} from '@/features/monitoring/SafeLimits';
import {WaterSopEditor} from '@/features/monitoring/WaterSopEditor';
import {RESEARCH_SOP,readScale,researchFor,scaleEntry,withResearch} from '@/domain/researchLimits';
import {SOP_MAX,readSop} from '@/domain/waterSop';
import {limitsText,sharedLimits,waterProblems} from '@/domain/waterLimits';
import {cropsWithLimits} from '@/repositories/cropLimits';
import {buildFieldCopy} from '@/repositories/cloud/fieldCopy';
import type {CropVariety,GrowingArea,MonitoringLog,PlantingCycle,StaffProfile} from '@/types/entities';
const app=vi.hoisted(()=>({currentUser:{id:'o',role:'OWNER',isActive:true},can:()=>true,notify:vi.fn()}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>app}));
const crop=(o:object={})=>({id:'c',cropName:'Selada',varietyName:'Romaine',phMin:null,phMax:null,ppmMin:null,ppmMax:null,updatedAt:'x',...o}) as CropVariety;
beforeEach(async()=>{for(const t of db.tables)await t.clear();});afterEach(()=>{cleanup();vi.clearAllMocks();});
const lim=(c:CropVariety,s:500|700=500)=>{const [x]=withResearch([c],s);return [x.phMin,x.phMax,x.ppmMin,x.ppmMax];};
it('riset jadi bawaan sementara, angka kebun selalu menang, dan kale serta mint tidak ditebak',()=>{
 expect([lim(crop()),lim(crop(),700)]).toEqual([[5.5,6.5,600,900],[5.5,6.5,840,1260]]);
 for(const n of ['Pakcoy','Pak Choy','Pakchoy','Bok Choy'])expect(lim(crop({cropName:n,varietyName:n}))).toEqual([5.5,7,750,1250]);
 expect(lim(crop({varietyName:'Bayam Merah'}))).toEqual([6,7,900,1250]);expect(lim(crop({cropName:'Kangkung',varietyName:'Bangkok'}))).toEqual([5.5,6.5,750,1000]);expect(lim(crop({cropName:'Basil',varietyName:'Basil'}))).toEqual([5.5,6,500,800]);
 for(const n of ['Kale','Mint','Sawi']){expect(researchFor(crop({cropName:n,varietyName:n}),500)).toBeNull();expect(lim(crop({cropName:n,varietyName:n}))).toEqual([null,null,null,null]);}
 expect(lim(crop({phMin:5.8}))).toEqual([5.8,null,600,900]);const own=crop({phMin:5,phMax:6,ppmMin:1,ppmMax:2});expect(withResearch([own],500)[0]).toBe(own);
 expect(limitsText(sharedLimits(withResearch([crop({phMin:5,phMax:6})],500)).ph,'ph')).toBe('5,0 sampai 6,0');expect(limitsText(sharedLimits(withResearch([crop()],500)).ppm,'ppm')).toBe('600 sampai 900 (sementara, dari riset)');
 expect(Object.values(RESEARCH_SOP).every(t=>t.length<=SOP_MAX&&!/\d+ ?ml/i.test(t))).toBe(true);
});
it('peringatan dari angka riset ditandai, dan skala tersimpan ikut ke salinan luring',()=>{
 const d={areas:[{id:'m',code:'A1'}] as GrowingArea[],cycles:[{areaId:'m',cropVarietyId:'c',status:'TUMBUH'}] as unknown as PlantingCycle[],logs:[{id:'l',areaId:'m',inspectionDate:'2026-12-25',inspectionTime:'07:00',shift:'PAGI',measurementVersion:2,phBefore:7.2,ppmBefore:700}] as unknown as MonitoringLog[]};
 expect(waterProblems({...d,crops:withResearch([crop()],500)},'2026-12-25').map(x=>x.text)).toEqual(['pH 7,2, di atas 6,5 (sementara, dari riset)']);
 expect([readScale(undefined),readScale({'skala-ppm':scaleEntry(700)}),readScale({'skala-ppm':scaleEntry(500)})]).toEqual([{scale:500,chosen:false},{scale:700,chosen:true},{scale:500,chosen:true}]);
 const copy=buildFieldCopy({...app.currentUser,fullName:'O'} as unknown as StaffProfile,{settings:[{id:'s',pageGuides:{'skala-ppm':scaleEntry(700),lain:{}}}]},'2026-12-25T00:00:00Z');expect((copy!.data.settings[0] as {pageGuides:object}).pageGuides).toEqual({'skala-ppm':scaleEntry(700)});
});
it('Pemilik memilih skala 700, lalu hanya angka yang ia ketik yang menjadi angka kebun',async()=>{
 await db.crops.add(crop());await db.settings.add({id:'s'} as never);const Live=()=>{const c=useLiveQuery(cropsWithLimits,[]);return c?<SafeLimits crops={c}/>:null;};render(<Live/>);
 expect(await screen.findByText(/PPM 600 sampai 900 \(sementara, dari riset\)/)).toBeTruthy();expect(await screen.findByText(/EC 1,2 sampai 1,8 mS\/cm. PPM memakai skala 500 \(sementara\)/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Skala 700'}));expect(await screen.findByText(/PPM 840 sampai 1.260/)).toBeTruthy();expect(screen.getByText(/EC 1,2 sampai 1,8 mS\/cm. PPM memakai skala 700\./)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Ubah batas aman'}));expect((screen.getByLabelText('PPM terendah') as HTMLInputElement).value).toBe('');fireEvent.change(screen.getByLabelText('pH terendah'),{target:{value:'5,8'}});fireEvent.change(screen.getByLabelText('pH tertinggi'),{target:{value:'6,2'}});fireEvent.click(screen.getByRole('button',{name:'Simpan batas'}));
 await waitFor(async()=>expect(await db.crops.get('c')).toMatchObject({phMin:5.8,phMax:6.2,ppmMin:null,ppmMax:null}));expect(await screen.findByText(/pH 5,8 sampai 6,2 · PPM 840 sampai 1.260 \(sementara/)).toBeTruthy();
});
it('langkah kebun menggantikan langkah riset satu per satu',async()=>{
 await db.settings.add({id:'s'} as never);render(<WaterSopEditor/>);expect(await screen.findAllByText(/\(sementara, dari riset\)/)).toHaveLength(4);
 fireEvent.click(screen.getByRole('button',{name:'Ubah langkah'}));fireEvent.change(screen.getByLabelText('pH di atas batas aman'),{target:{value:'Panggil Pak Budi'}});fireEvent.click(screen.getByRole('button',{name:'Simpan langkah'}));
 await waitFor(()=>expect(screen.queryByRole('button',{name:'Simpan langkah'})).toBeNull());expect(screen.getByText('Panggil Pak Budi')).toBeTruthy();expect(screen.getAllByText(/\(sementara, dari riset\)/)).toHaveLength(3);expect(readSop((await db.settings.get('s'))!.pageGuides)).toEqual({phTinggi:'Panggil Pak Budi',phRendah:'',ppmTinggi:'',ppmRendah:''});
});
