import {useState} from 'react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {Input,Modal} from '@/components/ui';
import {cleanInteger,groupInteger} from '@/domain/integerText';
afterEach(cleanup);
function Harga({seen,min='1'}:{seen:(v:string)=>void;min?:string}){const [v,setV]=useState('');return <Input label="Harga (Rp)" type="number" min={min} step="1" value={v} onChange={e=>{setV(e.target.value);seen(e.target.value);}}/>;}
describe('isian bilangan bulat',()=>{
 it('membaca titik sebagai pemisah ribuan',()=>{
  expect(cleanInteger('30.000')).toBe('30000');expect(cleanInteger('30.00')).toBe('3000');
  expect(cleanInteger('Rp 30.000,00',true)).toBe('30000');expect(cleanInteger('30,000',true)).toBe('30000');
  expect(cleanInteger('-5')).toBe('5');expect(cleanInteger('-5',false,true)).toBe('-5');expect(groupInteger('1250000')).toBe('1.250.000');
 });
 it('30.000 tersimpan sebagai 30000 dan tampil dengan titik',()=>{
  const seen=vi.fn();render(<Harga seen={seen}/>);const el=screen.getByLabelText('Harga (Rp)') as HTMLInputElement;
  fireEvent.change(el,{target:{value:'30.000'}});
  expect(seen).toHaveBeenLastCalledWith('30000');expect(el.value).toBe('30.000');expect(el.validity.valid).toBe(true);
  fireEvent.change(el,{target:{value:'0'}});expect(el.validity.valid).toBe(false);
 });
 it('berat pecahan tetap memakai input desimal',()=>{
  render(<Input label="Berat" type="number" step="0.001" value="2.5" onChange={()=>undefined}/>);
  expect((screen.getByLabelText('Berat') as HTMLInputElement).type).toBe('number');
 });
});
describe('pop-up',()=>{
 it('Esc menutup pop-up kosong, tetapi bertanya dulu bila isian sudah diubah',()=>{
  const close=vi.fn();render(<Modal open title="Uji" onClose={close}><Harga seen={()=>undefined}/></Modal>);
  fireEvent.keyDown(document,{key:'Escape'});expect(close).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Harga (Rp)'),{target:{value:'5'}});
  fireEvent.click(screen.getByRole('dialog'));expect(close).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Buang isian'));expect(close).toHaveBeenCalledTimes(2);
 });
});
