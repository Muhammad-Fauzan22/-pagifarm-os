// @vitest-environment node
import {createDecipheriv,createECDH,createPublicKey,hkdfSync,randomBytes,verify} from 'node:crypto';
import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
// @ts-expect-error modul server tanpa tipe
import {authorization,createKeys,encrypt,push,pushHost} from '../../server/webPush.mjs';
const device=()=>{const ecdh=createECDH('prime256v1');ecdh.generateKeys();const auth=randomBytes(16);return {ecdh,auth,row:{endpoint:'https://fcm.googleapis.com/fcm/send/x',p256dh:ecdh.getPublicKey('base64url'),auth:auth.toString('base64url')}};};
// Pembuka sandi terpisah memakai node:crypto, meniru yang dilakukan HP.
function open(body:Buffer,d:ReturnType<typeof device>){
 const salt=body.subarray(0,16),theirs=body.subarray(21,86),data=body.subarray(86),h=(s:Buffer,k:Buffer,i:Buffer,n:number)=>Buffer.from(hkdfSync('sha256',k,s,i,n));
 const secret=h(d.auth,d.ecdh.computeSecret(theirs),Buffer.concat([Buffer.from('WebPush: info\0'),d.ecdh.getPublicKey(),theirs]),32);
 const c=createDecipheriv('aes-128-gcm',h(salt,secret,Buffer.from('Content-Encoding: aes128gcm\0'),16),h(salt,secret,Buffer.from('Content-Encoding: nonce\0'),12));
 c.setAuthTag(data.subarray(-16));const out=Buffer.concat([c.update(data.subarray(0,-16)),c.final()]);expect(out.at(-1)).toBe(2);return out.subarray(0,-1).toString();
}
it('isi pemberitahuan hanya terbaca oleh perangkat tujuan',async()=>{const d=device(),body=Buffer.from(await encrypt('Cek pompa é',d.row));expect(open(body,d)).toBe('Cek pompa é');expect(()=>open(body,device())).toThrow();expect(body.toString()).not.toContain('pompa');});
it('tanda tangan VAPID sah untuk layanan tujuan',async()=>{
 const keys=await createKeys(),head:string=await authorization('https://web.push.apple.com/abc',keys,'https://contoh.id',1e12),token=head.match(/t=([^,]+), k=(.+)$/)!,[h,p,s]=token[1].split('.');
 expect(token[2]).toBe(keys.publicKey);expect(Buffer.from(keys.publicKey,'base64url')).toHaveLength(65);expect(JSON.parse(Buffer.from(p,'base64url').toString())).toEqual({aud:'https://web.push.apple.com',exp:1e9+43200,sub:'https://contoh.id'});
 const {kty,crv,x,y}=keys.privateKey;expect(verify('sha256',Buffer.from(h+'.'+p),{key:createPublicKey({key:{kty,crv,x,y},format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(s,'base64url'))).toBe(true);
});
it('hanya memanggil layanan push yang dikenal dan membuang perangkat mati',async()=>{
 for(const ok of ['https://fcm.googleapis.com/x','https://web.push.apple.com/x','https://updates.push.services.mozilla.com/x','https://wns2-sg2p.notify.windows.com/x'])expect(pushHost(ok)).toBe(true);
 for(const bad of ['http://fcm.googleapis.com/x','https://fcm.googleapis.com.jahat.id/x','https://169.254.169.254/','https://fcm.googleapis.com:8080/','https://a@fcm.googleapis.com/','bukan'])expect(pushHost(bad)).toBe(false);
 const keys=await createKeys(),reply=(status:number)=>vi.fn(async()=>new Response(null,{status}));
 expect(await push(device().row,{title:'a'},keys,'https://contoh.id',reply(201))).toBe('ok');expect(await push(device().row,{},keys,'https://contoh.id',reply(410))).toBe('gone');expect(await push(device().row,{},keys,'https://contoh.id',reply(500))).toBe('fail');
 const never=reply(201);expect(await push({...device().row,endpoint:'https://jahat.id'},{},keys,'https://contoh.id',never)).toBe('gone');expect(never).not.toHaveBeenCalled();
});
it('service worker selalu menampilkan pemberitahuan dan menolak tautan keluar',async()=>{
 const on:Record<string,(e:unknown)=>void>={},shown=vi.fn(async()=>undefined),opened=vi.fn(async()=>undefined);
 const self={addEventListener:(k:string,f:(e:unknown)=>void)=>{on[k]=f;},registration:{showNotification:shown,scope:'https://a/'},clients:{matchAll:async()=>[],openWindow:opened},location:{origin:'https://a'}};
 new Function('self','caches',readFileSync('public/sw.js','utf8'))(self,{});
 const waits:Promise<unknown>[]=[],waitUntil=(p:Promise<unknown>)=>waits.push(p);
 on.push({data:{json:()=>({title:'Tugas',body:'Cek',link:'//jahat.id'})},waitUntil});on.push({data:{json:()=>{throw Error();}},waitUntil});await Promise.all(waits);
 expect(shown).toHaveBeenNthCalledWith(1,'Tugas',expect.objectContaining({data:{link:'/notifikasi'}}));expect(shown).toHaveBeenNthCalledWith(2,'PagiFarm',expect.anything());
 on.notificationclick({notification:{close:vi.fn(),data:{link:'/tugas'}},waitUntil});await Promise.all(waits);expect(opened).toHaveBeenCalledWith('/tugas');
});
