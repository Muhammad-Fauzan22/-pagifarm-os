import {describe,expect,it} from 'vitest';
import {columnStats,compareCells,normalizeCell,parseDate,parseNumber,parsePlainNumber,parseTsv,toTsv} from '@/domain/gridData';
import {auditText} from '@/domain/auditText';
import {invoicePaymentLines} from '@/domain/invoicePayment';

describe('angka, tanggal, dan urutan tabel',()=>{
 it('membaca angka format Indonesia',()=>{
  expect(parsePlainNumber('Rp 1.250.000')).toBe(1250000);expect(parsePlainNumber('-Rp 5.000')).toBe(-5000);
  expect(parsePlainNumber('12,5')).toBe(12.5);expect(parsePlainNumber('6.5')).toBe(6.5);expect(parsePlainNumber('1.200')).toBe(1200);
  expect(parseNumber('20,75 kg')).toBe(20.75);expect(parseNumber('98,9%')).toBe(98.9);
  expect(parsePlainNumber('12 kg')).toBeNull();expect(parseNumber('SEM-001')).toBeNull();expect(parsePlainNumber('1.2.3')).toBeNull();
 });
 it('membaca tanggal dan menolak tanggal mustahil',()=>{
  expect(parseDate('21 Des 2026')).toBe('2026-12-21');expect(parseDate('3 Agu 2026')).toBe('2026-08-03');expect(parseDate('05/12/2026')).toBe('2026-12-05');expect(parseDate('2026-12-05')).toBe('2026-12-05');
  expect(parseDate('31/02/2026')).toBeNull();expect(parseDate('halo')).toBeNull();
 });
 it('mengurutkan menurut arti dan menaruh sel kosong di bawah pada dua arah',()=>{
  const up=(a:string[])=>a.slice().sort((x,y)=>compareCells(x,y)),down=(a:string[])=>a.slice().sort((x,y)=>compareCells(x,y,-1));
  expect(up(['Rp 9.000','—','Rp 10.000'])).toEqual(['Rp 9.000','Rp 10.000','—']);expect(down(['Rp 9.000','—','Rp 10.000'])).toEqual(['Rp 10.000','Rp 9.000','—']);
  expect(up(['2 Jan 2027','30 Des 2026'])).toEqual(['30 Des 2026','2 Jan 2027']);expect(up(['B10','B2'])).toEqual(['B2','B10']);
 });
 it('menghitung kolom hanya bila seluruh isinya angka',()=>{
  expect(columnStats(['Rp 1.000','Rp 3.000','—']).numeric).toEqual({sum:4000,average:2000,min:1000,max:3000,money:true});
  expect(columnStats(['10','A'])).toMatchObject({rows:2,filled:2,unique:2,numeric:null});
 });
});
describe('salin dan tempel',()=>{
 it('bolak-balik dengan format papan klip spreadsheet',()=>{
  const rows=[['a "b"','dua\nbaris'],['x\ty','']];expect(parseTsv(toTsv(rows))).toEqual(rows);expect(parseTsv('1\t2\r\n3\t4\r\n')).toEqual([['1','2'],['3','4']]);
 });
 it('menyesuaikan jenis sel tanpa menebak',()=>{
  expect(normalizeCell('number',undefined,'Rp 4.500')).toEqual({value:'4500'});expect(normalizeCell('number',undefined,'banyak')).toHaveProperty('error');
  expect(normalizeCell('date',undefined,'21/12/2026')).toEqual({value:'2026-12-21'});
  expect(normalizeCell('text',[{value:'b7',label:'B7'}],'b7')).toEqual({value:'b7'});expect(normalizeCell('text',[{value:'id-1',label:'Bayam Hijau'}],'bayam hijau')).toEqual({value:'id-1'});expect(normalizeCell('text',[{value:'id-1',label:'Bayam'}],'Kale')).toHaveProperty('error');
 });
});
describe('riwayat tanpa data mentah',()=>{
 const log=(action:string,entityType:string,summary:string)=>auditText({action,entityType,summary});
 it('meringkas catatan hapus dan koreksi',()=>{
  expect(log('REMOVE_PACKING','packing',JSON.stringify({reason:'Hapus',before:{id:'x',packingCode:'KMS-261221-001'}}))).toBe('Pengemasan KMS-261221-001 dihapus. Alasan: Hapus.');
  expect(log('REMOVE_TNM','planting_cycles','TNM-261221-001 hapus '+JSON.stringify({id:'x',batchCode:'TNM-261221-001'}))).toBe('Penanaman TNM-261221-001 dihapus. Alasan: hapus.');
  expect(log('EDIT_SEM','nursery_batches','Salah input '+JSON.stringify({before:{batchCode:'SEM-1',trayCount:24},after:{batchCode:'SEM-1',trayCount:25}}))).toBe('Semai SEM-1 diubah: jumlah baki 24 → 25. Alasan: Salah input.');
 });
 it('tidak pernah menampilkan JSON, termasuk yang rusak, dan membiarkan kalimat biasa',()=>{
  expect(log('REMOVE_X','monitoring','{"reason":"hapus","before":{"id"')).not.toContain('{');expect(log('X','y','Arsip program pelatihan.')).toBe('Arsip program pelatihan.');
 });
});
it('invoice memakai rekening yang ditetapkan',()=>{const t=invoicePaymentLines().join(' ');expect(t).toContain('Bank Mandiri');expect(t).toContain('1270007462557');expect(t).toContain('Firdaus');});
