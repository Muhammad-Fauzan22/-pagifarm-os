import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

const mocks = vi.hoisted(() => {
  const rows = new Map<string, unknown[]>();
  const staff = {name:'staff',clear:vi.fn(async()=>{rows.delete('staff');}),bulkPut:vi.fn(async(data:unknown[])=>{rows.set('staff',data);})};
  const cash = {name:'cashTransactions',clear:vi.fn(async()=>{rows.delete('cashTransactions');}),bulkPut:vi.fn(async(data:unknown[])=>{rows.set('cashTransactions',data);})};
  return {rows, db:{tables:[staff,cash],transaction:vi.fn(async(_mode:unknown,_tables:unknown,work:()=>Promise<void>)=>work())}, auth:{getSession:vi.fn(),signInWithPassword:vi.fn(),signOut:vi.fn(),onAuthStateChange:vi.fn()}, fetch:vi.fn()};
});
vi.mock('@/lib/env',()=>({appEnv:{dataMode:'supabase',supabaseUrl:'https://local.invalid',supabasePublishableKey:'fake'}}));
vi.mock('@/lib/supabase',()=>({getSupabaseClient:()=>({auth:mocks.auth})}));
vi.mock('@/repositories/local/db',()=>({db:mocks.db}));
const session = (id:string) => ({ data:{session:{access_token:'fake-token-'+id,user:{id}}} });
const response = (id:string,data?:Record<string,unknown[]>,version=10) => new Response(JSON.stringify({user:{id,isActive:true,role:id==='owner'?'OWNER':'OPERATOR'},version,data}),{status:200});
let userChanged: (event:AuthChangeEvent, session:Session|null)=>void;
beforeEach(()=> {
  vi.resetModules(); vi.clearAllMocks(); mocks.rows.clear();
  mocks.auth.onAuthStateChange.mockImplementation(cb=>{userChanged=cb;return {data:{subscription:{unsubscribe:vi.fn()}}};});
  mocks.auth.signOut.mockResolvedValue({error:null});
  vi.stubGlobal('fetch',mocks.fetch);
});
afterEach(()=>{vi.unstubAllGlobals();});

describe('Identity-bound in-memory cloud snapshot',()=>{
  it('never reuses owner version/financial snapshot for another account',async()=>{
    const client = await import('@/repositories/cloud/client');
    client.observeCloudAuth();
    mocks.auth.getSession.mockResolvedValue(session('owner'));
    mocks.fetch.mockResolvedValueOnce(response('owner',{staff:[{id:'owner'}],cashTransactions:[{id:'private'}]}));
    await client.cloudRefresh();
    expect(mocks.rows.get('cashTransactions')).toEqual([{id:'private'}]);
    userChanged('SIGNED_IN',session('operator').data.session as unknown as Session);
    mocks.auth.getSession.mockResolvedValue(session('operator'));
    mocks.fetch.mockResolvedValueOnce(response('operator',{staff:[{id:'operator'}]}));
    await client.cloudRefresh();
    const body=JSON.parse(mocks.fetch.mock.calls.at(-1)?.[1].body);
    expect(body.version).toBe(-1);
    expect(mocks.rows.has('cashTransactions')).toBe(false);
    expect(mocks.rows.get('staff')).toEqual([{id:'operator'}]);
  });
  it('discards snapshot that completes after external signout',async()=>{
    const client=await import('@/repositories/cloud/client');
    client.observeCloudAuth();
    const listener=vi.fn();client.onCloudUser(listener);
    mocks.auth.getSession.mockResolvedValue(session('owner'));
    let finish:(value:Response)=>void=()=>{};
    mocks.fetch.mockImplementationOnce(()=>new Promise<Response>(resolve=>{finish=resolve;}));
    const refresh=client.cloudRefresh();
    await vi.waitFor(()=>expect(mocks.fetch).toHaveBeenCalledTimes(1));
    userChanged('SIGNED_OUT',null);
    finish(response('owner',{cashTransactions:[{id:'private'}]}));
    await expect(refresh).rejects.toThrow('Sesi berubah');
    expect(listener).toHaveBeenLastCalledWith(null);
    await vi.waitFor(()=>expect(mocks.rows.size).toBe(0));
  });
  it('rejects stale mutation if the SDK session identity changes without event',async()=>{
    const client=await import('@/repositories/cloud/client');
    mocks.auth.getSession.mockResolvedValue(session('owner'));
    mocks.fetch.mockResolvedValueOnce(response('owner',{staff:[{id:'owner'}]}));
    await client.cloudRefresh();
    mocks.auth.getSession.mockResolvedValue(session('operator'));
    await expect(client.cloudCommand('createCash',[])).rejects.toThrow('Sesi berubah');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.rows.size).toBe(0);
  });
  it('sinyal putus tidak mengeluarkan akun, sesi yang benar-benar habis tetap menghapus data',async()=>{
    const client=await import('@/repositories/cloud/client');const listener=vi.fn();client.onCloudUser(listener);
    mocks.auth.getSession.mockResolvedValue(session('owner'));mocks.fetch.mockResolvedValueOnce(response('owner',{staff:[{id:'owner'}]}));await client.cloudRefresh();
    expect(client.lastSyncedAt()).toBeTruthy();listener.mockClear();
    mocks.auth.getSession.mockResolvedValue({data:{session:null},error:{name:'AuthRetryableFetchError'}});await expect(client.cloudRefresh()).rejects.toThrow('belum dapat dihubungi');
    expect(mocks.rows.has('staff')).toBe(true);expect(listener).not.toHaveBeenCalled();
    mocks.auth.getSession.mockResolvedValue({data:{session:null},error:null});await expect(client.cloudRefresh()).rejects.toThrow('Sesi habis');
    expect(mocks.rows.size).toBe(0);expect(listener).toHaveBeenLastCalledWith(null);expect(client.lastSyncedAt()).toBeNull();
  });
  describe('salinan data kebun',()=>{
    const TOKEN='sb-local-auth-token',day=86400000,snap={staff:[{id:'operator'}],areas:[{id:'a',code:'A1',biaya:9}],crops:[],nurseryBatches:[],plantingCycles:[{id:'c',status:'TUMBUH',trainingSales:[{harga:1}]},{id:'x',status:'SELESAI'}],monitoringLogs:[{id:'baru',inspectionDate:new Date().toISOString().slice(0,10)},{id:'lama',inspectionDate:'2020-01-01'}],cashTransactions:[{id:'private'}],customers:[{id:'p'}],invoices:[{id:'i'}],settings:[{id:'s',farmName:'QA',financeNote:'x',pageGuides:{'langkah-air':{fieldTips:['phTinggi: a']},lain:{}}}]};
    const load=async(who='operator')=>{localStorage.setItem(TOKEN,JSON.stringify({user:{id:who}}));mocks.auth.getSession.mockResolvedValue(session(who));mocks.fetch.mockResolvedValueOnce(response(who,snap));const client=await import('@/repositories/cloud/client');await client.cloudRefresh();return client;};
    const copy=async()=>(await import('@/repositories/cloud/fieldCopy')).readCopy();
    const restart=async()=>{vi.resetModules();mocks.rows.clear();return import('@/repositories/cloud/client');};
    beforeEach(async()=>{localStorage.clear();sessionStorage.clear();await (await import('@/repositories/cloud/fieldCopy')).removeCopy();});afterEach(()=>{localStorage.clear();sessionStorage.clear();});
    it('hanya berisi meja, tanaman, dan monitoring',async()=>{
      await load();const c=(await copy())!;expect(Object.keys(c.data).sort()).toEqual(['areas','crops','monitoringLogs','nurseryBatches','plantingCycles','settings','staff']);
      expect(c.data.areas).toEqual([{id:'a',code:'A1'}]);expect(c.data.plantingCycles).toEqual([{id:'c',status:'TUMBUH'}]);expect(c.data.monitoringLogs.map(l=>l.id)).toEqual(['baru']);
      expect(c.data.settings).toEqual([{id:'s',farmName:'QA',pageGuides:{'langkah-air':{fieldTips:['phTinggi: a']}}}]);expect(JSON.stringify(c)).not.toMatch(/private|customers|harga|biaya|financeNote/);
      const {buildFieldCopy}=await import('@/repositories/cloud/fieldCopy');expect(buildFieldCopy({id:'f',role:'FINANCE',isActive:true} as never,snap,new Date().toISOString())).toBeNull();
    });
    it('dibuka hanya untuk akun yang sama dan belum lewat tiga hari',async()=>{
      await load();let client=await restart();expect(await client.openFieldCopy()).toMatchObject({user:{id:'operator'}});
      client=await restart();localStorage.setItem(TOKEN,JSON.stringify({user:{id:'owner'}}));expect(await client.openFieldCopy()).toBeNull();expect(await copy()).toBeUndefined();
      const {copyUsable}=await import('@/repositories/cloud/fieldCopy'),at=(n:number)=>({user:'u',at:new Date(Date.now()+n).toISOString()}) as never;
      expect([-2.9*day,-3.1*day,day].map(n=>copyUsable(at(n),'u'))).toEqual([true,false,false]);
    });
    it('sinyal putus mempertahankannya; ditolak server atau keluar menghapusnya',async()=>{
      await load();let client=await restart();client.observeCloudAuth();await client.openFieldCopy();
      userChanged('INITIAL_SESSION',null);mocks.fetch.mockRejectedValueOnce(new TypeError('network'));await expect(client.cloudRefresh()).rejects.toThrow();expect(await copy()).toBeTruthy();
      mocks.fetch.mockResolvedValueOnce(new Response('{"error":"nonaktif"}',{status:403}));await expect(client.cloudRefresh()).rejects.toThrow();expect(await copy()).toBeUndefined();
      client=await restart();client=await load();expect(await copy()).toBeTruthy();await client.cloudLogout();expect(await copy()).toBeUndefined();expect(await client.openFieldCopy()).toBeNull();
    });
    it('menyimpan dari salinan memuat data server lebih dulu',async()=>{
      await load();const client=await restart();await client.openFieldCopy();mocks.fetch.mockClear();mocks.fetch.mockResolvedValueOnce(response('operator',snap,12)).mockResolvedValueOnce(response('operator',undefined,13));
      await client.cloudCommand('x',[]);expect(mocks.fetch.mock.calls.map(c=>{const b=JSON.parse(c[1].body);return [b.command,b.version];})).toEqual([['snapshot',-1],['x',12]]);
    });
  });
});
