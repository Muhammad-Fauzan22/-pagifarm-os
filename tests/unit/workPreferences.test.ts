import { describe, expect, it } from 'vitest';
import { capture, type Entry } from '../../src/domain/workspace';
import {
  agendaDraft, blueprint, byGroup, checkDate, choices, cleanBlueprint, extra, isLens, moveBlock, range,
} from '../../src/domain/workPreferences';

const today = '2026-12-29';
const e: Entry = {
 key: 't', title: 'Pompa', person: 'Saya', kind: 'Catatan', stage: 'Dikerjakan', scope: 'Pribadi',
 summary: '', from: today, due: '2027-01-03', own: true, pin: false, go: () => {},
 steps: { total: 2, done: 1 }, attached: true,
};
describe('Pekerjaan harian', () => {
 it('mengikuti WIB dan hari berikutnya saat melewati akhir tahun',()=>{
   expect(capture('Cek /jumat',today)).toEqual({title:'Cek',body:'',due:'2027-01-01'});
   expect(capture('Cek /selasa',today).due).toBe('2027-01-05');
   expect(capture('Cek /lusa',today).due).toBe('2026-12-31');
   expect(capture('https://example.org/senin',today).due).toBe('');
 });
 it('menghitung periode bergerak setiap kali tampilan dibuka',()=>{
   expect(range('Pekan ini',today,'','')).toEqual(['2026-12-28','2027-01-03']);
   expect(range('Pekan depan',today,'','')).toEqual(['2027-01-04','2027-01-10']);
   expect(range('7 hari ke depan',today,'','')).toEqual(['2026-12-30','2027-01-05']);
   expect(checkDate('2027-02-29')).toBe(false);
 });
 it('menyertakan batas tanggal dan mengabaikan item tanpa tenggat di rentang',()=>{
   expect(extra(e,[e.due,e.due],'Dengan lampiran')).toBe(true);
   expect(extra({...e,due:''},['',e.due],'Semua isi')).toBe(false);
   expect(extra(e,['',''],'Semua langkah selesai')).toBe(false);
   expect(extra(e,['',''],'Ada langkah terbuka')).toBe(true);
   expect(extra({...e,steps:{total:0,done:0}},['',''],'Semua langkah selesai')).toBe(false);
 });
 it('mengelompokkan hanya item yang diberikan',()=>{
   expect(byGroup([e,{...e,key:'n',kind:'Tugas'}],'kind').map(([k,v])=>[k,v.length])).toEqual([['Catatan',1],['Tugas',1]]);
   expect(byGroup([],'person')).toEqual([]);
 });
 it('menolak pengaturan rusak dan tanggal terbalik',()=>{
   const v={name:'Pagi',view:'Tabel',sort:'Terbaru',kind:'',status:'',condition:'Semua isi',period:'Rentang tanggal',after:today,before:e.due,hidden:['Sumber']};
   expect(isLens(v)).toBe(true);
   expect(isLens({...v,before:'2026-01-01'})).toBe(false);
   expect(isLens({...v,hidden:[{}]})).toBe(false);
   expect(isLens(null)).toBe(false);
 });
 it('menyalin templat tanpa jawaban dan mempertahankan aturan',()=>{
   const f={label:'Kondisi',required:true,type:'choice',choices:'Baik | Cek | Baik',value:'RAHASIA'};
   const v={title:'Pompa',fields:[f],steps:['Periksa'],offset:'0',rule:'pin'};
   expect(blueprint(v)).toBe(true);
   expect(choices(f.choices)).toEqual(['Baik','Cek']);
   expect(JSON.stringify(cleanBlueprint(v))).not.toContain('RAHASIA');
   expect(cleanBlueprint(v).rule).toBe('pin');
   expect(blueprint({...v,fields:[f,f]})).toBe(false);
   expect(blueprint({...v,fields:[{...f,choices:'A|A'}]})).toBe(false);
 });
 it('memindahkan satu blok beserta tanda centang dan menjaga baris kosong',()=>{
   const v='Judul\n[x] A\nB\n';
   expect(moveBlock(v,1,1)).toBe('Judul\nB\n[x] A\n');
   expect(moveBlock(v,0,-1)).toBe(v);
   expect(moveBlock(v,2,-1)).toBe('Judul\nB\n[x] A\n');
 });
});
it('daftar pilihan tidak menyalin isi, lampiran atau baris perintah dari judul',()=>{
 const text=agendaDraft([{...e,summary:'rahasia',title:'Kebun\n[x] pompa'}]);
 expect(text).toBe('[ ] Kebun [x] pompa · 2027-01-03');
});
