import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {CancelButton,Input,Modal} from '@/components/ui';
import {ConfirmHost} from '@/components/ui/ConfirmHost';
import {MissingData} from '@/components/ui/MissingData';
import {areaNeedsCheck,calculateConfirmedCapacity} from '@/domain/calculations';
import {searchEntries} from '@/domain/globalSearch';
import {emptyMeasurementForm,measurementProblem,parseMeasurementForm} from '@/domain/monitoringMeasurements';
import type {GrowingArea} from '@/types/entities';

const area=(p:Partial<GrowingArea>)=>({id:'a',code:'A1',name:'A1',isActive:true,isArchived:false,verificationStatus:'verified',capacityHoles:900,occupiedHoles:0,installationType:'NFT',areaType:'PRODUCTION',...p}) as GrowingArea;

describe('temuan audit aplikasi',()=>{
 afterEach(()=>vi.restoreAllMocks());
 it('menghitung meja dengan aturan yang sama di semua halaman (APP-001)',()=>{
  const list=[area({id:'1'}),area({id:'2',verificationStatus:'provisional'}),area({id:'3',areaType:'NURSERY',capacityHoles:null}as Partial<GrowingArea>)];
  const cap=calculateConfirmedCapacity(list);
  expect(cap.totalAreasCount).toBe(3);
  expect(cap.unverifiedAreasCount).toBe(list.filter(areaNeedsCheck).length);
  expect(cap.verifiedAreasCount+cap.unverifiedAreasCount).toBe(cap.totalAreasCount);
 });
 it('memberi tahu isian ukuran yang salah sebelum disimpan, sama dengan aturan simpan (APP-003)',()=>{
  expect(measurementProblem('phBefore','abc')).toMatch(/angka/);
  expect(measurementProblem('phBefore','15')).toMatch(/0 sampai 14/);
  expect(measurementProblem('ppmBefore','-5')).toMatch(/kurang dari 0/);
  for(const ok of ['','6,2','6.2'])expect(measurementProblem('phBefore',ok)).toBeUndefined();
  for(const bad of ['abc','-5'])expect(()=>parseMeasurementForm({...emptyMeasurementForm(),phBefore:bad})).toThrow();
 });
 it('menjelaskan angka di luar batas dalam bahasa Indonesia (APP-004, APP-012)',async()=>{
  render(<form><Input label="Lubang" required type="number" max={912} value="1000" onChange={()=>{}} error="Meja A1 hanya tersisa 912 lubang."/></form>);
  expect(screen.getByLabelText(/Lubang/)).toHaveAttribute('aria-invalid','true');
  expect(screen.getByText('Meja A1 hanya tersisa 912 lubang.')).toBeInTheDocument();
 });
 it('memberi tautan ke data induk yang masih kosong (APP-002)',()=>{
  render(<MemoryRouter><MissingData text="Belum ada komoditas." to="/komoditas" label="Tambah"/></MemoryRouter>);
  expect(screen.getByRole('link',{name:'Tambah'})).toHaveAttribute('href','/komoditas');
 });
 it('Batal menanyakan dulu bila isian belum disimpan (APP-015)',async()=>{
  const close=vi.fn();
  render(<><Modal open title="Uji" onClose={close}><Input label="Nama" defaultValue=""/><CancelButton onClick={close}>Batal</CancelButton></Modal><ConfirmHost/></>);
  fireEvent.click(screen.getByRole('button',{name:'Batal'}));expect(close).toHaveBeenCalledTimes(1);
  fireEvent.input(screen.getByLabelText('Nama'),{target:{value:'Budi'}});
  fireEvent.click(screen.getByRole('button',{name:'Batal'}));
  await waitFor(()=>expect(screen.getByText(/belum disimpan/i)).toBeInTheDocument());
  expect(close).toHaveBeenCalledTimes(1);
 });
 it('pencarian memaafkan satu huruf salah, tetapi tidak untuk kode (APP-018)',()=>{
  const rows=[{id:'1',kind:'Komoditas',title:'Selada Keriting',to:'/'},{id:'2',kind:'Meja',title:'Meja A1',to:'/'},{id:'3',kind:'Pesanan',title:'ORD-2026',to:'/'}];
  for(const typo of ['sealda','selda','seladda','salada'])expect(searchEntries(rows,typo)[0]?.items[0].id).toBe('1');
  expect(searchEntries(rows,'2027')).toEqual([]);
  expect(searchEntries(rows,'selada')[0].items).toHaveLength(1);
 });
});
