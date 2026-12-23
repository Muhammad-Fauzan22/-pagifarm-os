import 'fake-indexeddb/auto';
import {beforeEach,describe,expect,it} from 'vitest';
import {db} from '@/repositories/local/db';
import {setInvoiceProfileTx} from '@/repositories/local/commercialWorkflowEngine';
import {INVOICE_PAYMENT,invoiceNumberFor,whatsAppLink} from '@/domain/invoicePayment';
import type {AppSettings,StaffProfile} from '@/types/entities';
const owner={id:'o',fullName:'QA',role:'OWNER',isActive:true} as StaffProfile,stamp='2026-01-01T00:00:00.000Z';
describe('identitas invoice',()=>{
 beforeEach(async()=>{await db.settings.clear();await db.settings.put({id:'s',updatedAt:stamp} as AppSettings);});
 it('memberi nomor urut per tanggal tanpa mengulang',()=>{
  expect(invoiceNumberFor('2026-12-17',[])).toBe('PF-261217-001');
  expect(invoiceNumberFor('2026-12-17',['PF-261217-001','PF-261217-004','PF-261216-009','INV-2026-0008'])).toBe('PF-261217-005');
 });
 it('hanya Pemilik yang boleh mengganti rekening, dan perubahan bersamaan ditolak',async()=>{
  const profile={...INVOICE_PAYMENT,bankName:'Bank Uji',accountNumber:'0001112223'};
  await expect(setInvoiceProfileTx({expectedUpdatedAt:stamp,profile},{...owner,role:'MANAGER'})).rejects.toThrow('Pemilik');
  await expect(setInvoiceProfileTx({expectedUpdatedAt:stamp,profile:{...profile,accountNumber:'abc'}},owner)).rejects.toThrow();
  await setInvoiceProfileTx({expectedUpdatedAt:stamp,profile},owner);
  expect((await db.settings.get('s'))?.invoiceProfile).toEqual(profile);
  await expect(setInvoiceProfileTx({expectedUpdatedAt:stamp,profile},owner)).rejects.toThrow('berubah');
 });
 it('menyusun tautan WhatsApp dari format nomor Indonesia',()=>{
  expect(whatsAppLink('0812-3456-7890','Halo & terima kasih')).toBe('https://wa.me/6281234567890?text=Halo%20%26%20terima%20kasih');
  expect(whatsAppLink('+62 812 3456 7890','x')).toContain('/6281234567890?');expect(whatsAppLink('','x')).toBeNull();
 });
});
