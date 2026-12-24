import 'fake-indexeddb/auto';
import {beforeAll,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {generateDemoDataset} from '@/data/demo/seed';
import {db} from '@/repositories/local/db';
import {createBackup,inspectBackup,isStale} from '@/services/backup';
import {BackupSettings} from '@/features/settings/BackupSettings';

const {user,rpc}=vi.hoisted(()=>({user:{id:'qa',role:'OWNER',isActive:true},rpc:vi.fn()}));
vi.mock('@/app/providers/AppContext',()=>({useApp:()=>({currentUser:user,notify:vi.fn()})}));
vi.mock('@/repositories/cloud/client',()=>({isCloud:true,cloudClient:()=>({rpc})}));
beforeAll(async()=>{
 const data=generateDemoDataset() as unknown as Record<string,object[]|object>;
 for(const table of db.tables){const rows=data[table.name];if(rows)await table.bulkPut(Array.isArray(rows)?rows:[rows]);}
 await db.staff.toCollection().modify(s=>{Object.assign(s,{passwordHash:'rahasia-hash',passwordSalt:'rahasia-salt'});});
 await db.authSessions.put({token:'rahasia-token',userId:'x',createdAt:'',expiresAt:''});
});
it('cadangan lengkap, bisa dibuka kembali, tanpa sandi dan sesi',async()=>{
 const file=await createBackup(),text=JSON.stringify(file),summary=await inspectBackup(text);
 expect(text).not.toMatch(/rahasia/);expect(file.data.salesOrders).toEqual(JSON.parse(JSON.stringify(await db.salesOrders.toArray())));
 let total=0;for(const t of db.tables)if(!['authSessions','loginAttempts','syncQueue'].includes(t.name))total+=await t.count();
 expect(summary.records).toBe(total);
});
it('file yang berubah, terpotong, atau salah jenis ditolak',async()=>{
 const file=await createBackup(),text=JSON.stringify(file);file.data.areas.pop();
 await expect(inspectBackup(JSON.stringify(file))).rejects.toThrow(/berubah atau terpotong/);
 await expect(inspectBackup(text.slice(0,-50))).rejects.toThrow(/rusak/);await expect(inspectBackup('{"a":1}')).rejects.toThrow(/bukan cadangan/);
});
it('kartu menampilkan tanggal terakhir, peringatan terlambat, dan hanya untuk Pemilik',async()=>{
 const latest=(hours:number)=>({data:{total:3,oldestDay:'2026-01-01',latest:{takenAt:new Date(Date.now()-hours*3600000).toISOString(),verifiedAt:new Date().toISOString(),records:1234}}});
 rpc.mockResolvedValueOnce(latest(5));render(<BackupSettings/>);expect(await screen.findByText('Aman')).toBeInTheDocument();expect(screen.getByText(/1\.234 catatan/)).toBeInTheDocument();cleanup();
 rpc.mockResolvedValueOnce(latest(50));render(<BackupSettings/>);expect(await screen.findByText('Perlu diperiksa')).toBeInTheDocument();cleanup();
 rpc.mockResolvedValueOnce({error:{code:'PGRST202'}});render(<BackupSettings/>);expect(await screen.findByText(/belum diaktifkan/)).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('File cadangan'),{target:{files:[{text:async()=>JSON.stringify(await createBackup())}]}});expect(await screen.findByText(/File utuh/)).toBeInTheDocument();cleanup();
 user.role='MANAGER';const {container}=render(<BackupSettings/>);expect(container).toBeEmptyDOMElement();
 expect(isStale(new Date(Date.now()-35*3600000).toISOString())).toBe(false);
});
