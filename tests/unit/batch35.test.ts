import 'fake-indexeddb/auto';
import {beforeEach,it,expect} from 'vitest';
import {db} from '@/repositories/local/db';
import {removeManagedRowTx,type ManagedRemoval} from '@/repositories/local/removeManagedRowEngine';
import {canCorrectPurchaseDraft} from '@/domain/commerceV2';
import type {StaffProfile,InventoryItem,Purchase,FarmTask,Incident} from '@/types/entities';
const owner={id:'qa-owner',role:'OWNER',fullName:'QA',isActive:true} as StaffProfile;
const stamp='2026-01-01T00:00:00Z';
const req=(kind:ManagedRemoval['kind'],id:string):ManagedRemoval=>({kind,id,expectedUpdatedAt:stamp,reason:'Salah catat QA'});
beforeEach(async()=>{for(const t of db.tables)await t.clear();});
it('archives zero stock only, prevents stale writes and unauthorized deletion',async()=>{
 const r={id:'item',sku:'QA',name:'QA',isActive:true,currentStock:5,createdAt:stamp,updatedAt:stamp} as InventoryItem;await db.inventoryItems.add(r);
 const v=req('inventory',r.id);
 await expect(removeManagedRowTx(v,{...owner,role:'OPERATOR'})).rejects.toThrow('Akses');
 await expect(removeManagedRowTx(v,owner)).rejects.toThrow('Stok');
 await db.inventoryItems.update(r.id,{currentStock:0});
 await expect(removeManagedRowTx({...v,expectedUpdatedAt:'stale'},owner)).rejects.toThrow('berubah');
 await removeManagedRowTx(v,owner);expect((await db.inventoryItems.get(r.id))?.isActive).toBe(false);expect(await db.auditLogs.count()).toBe(1);
});
it('cancels only untouched purchase, preserves identity, and rejects repeat',async()=>{
 const r={id:'p',recordingVersion:2,createdAt:stamp,items:[],paidAmountIdr:0,paymentStatus:'BELUM_DIBAYAR',inventoryReceived:false} as unknown as Purchase;await db.purchases.add(r);
 await removeManagedRowTx(req('purchase','p'),owner);const p=(await db.purchases.get('p'))!;expect(p.cancelledAt).toBeTruthy();expect(canCorrectPurchaseDraft(p)).toBe(false);
 await expect(removeManagedRowTx(req('purchase','p'),owner)).rejects.toThrow();expect(await db.auditLogs.count()).toBe(1);
 await db.purchases.add({...r,id:'posted',inventoryReceived:true});await expect(removeManagedRowTx(req('purchase','posted'),owner)).rejects.toThrow('diproses');
});
it('cancels task and retains audit; blocks removal of incident still linked to a task',async()=>{
 await db.tasks.add({id:'task',incidentId:'incident',status:'BELUM_DIKERJAKAN',createdAt:stamp,updatedAt:stamp} as FarmTask);
 await db.incidents.add({id:'incident',createdAt:stamp,updatedAt:stamp} as Incident);
 await expect(removeManagedRowTx(req('incident','incident'),owner)).rejects.toThrow('terkait tugas');
 await removeManagedRowTx(req('task','task'),owner);expect((await db.tasks.get('task'))?.status).toBe('DIBATALKAN');
 expect(await db.auditLogs.count()).toBe(1);expect(await db.incidents.get('incident')).toBeTruthy();
});
