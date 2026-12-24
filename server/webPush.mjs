// Web Push tanpa pustaka: enkripsi aes128gcm (RFC 8291) dan tanda tangan VAPID (RFC 8292) dengan WebCrypto.
const text=new TextEncoder(),EC={name:'ECDH',namedCurve:'P-256'},SIGN={name:'ECDSA',namedCurve:'P-256'};
export const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const join=(...parts)=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};
async function hkdf(salt,secret,info,length){const key=await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},key,length*8));}
// Hanya layanan push peramban yang dikenal, supaya server tidak bisa disuruh memanggil alamat lain.
const HOSTS=[/^fcm\.googleapis\.com$/,/\.push\.apple\.com$/,/\.push\.services\.mozilla\.com$/,/\.notify\.windows\.com$/];
export function pushHost(endpoint){try{const u=new URL(endpoint);return u.protocol==='https:'&&!u.port&&!u.username&&HOSTS.some(h=>h.test(u.hostname));}catch{return false;}}
export async function createKeys(){const pair=await crypto.subtle.generateKey(SIGN,true,['sign','verify']);return {publicKey:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:await crypto.subtle.exportKey('jwk',pair.privateKey)};}
export async function encrypt(message,device){
 const theirs=unb64(device.p256dh),pair=await crypto.subtle.generateKey(EC,true,['deriveBits']),mine=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:await crypto.subtle.importKey('raw',theirs,EC,false,[])},pair.privateKey,256));
 const secret=await hkdf(unb64(device.auth),shared,join(text.encode('WebPush: info\0'),theirs,mine),32),salt=crypto.getRandomValues(new Uint8Array(16));
 const key=await crypto.subtle.importKey('raw',await hkdf(salt,secret,text.encode('Content-Encoding: aes128gcm\0'),16),'AES-GCM',false,['encrypt']),iv=await hkdf(salt,secret,text.encode('Content-Encoding: nonce\0'),12);
 return join(salt,new Uint8Array([0,0,16,0,65]),mine,new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,join(text.encode(message),new Uint8Array([2])))));
}
export async function authorization(endpoint,keys,subject,now=Date.now()){
 const part=v=>b64(text.encode(JSON.stringify(v))),head=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+43200,sub:subject});
 const key=await crypto.subtle.importKey('jwk',keys.privateKey,SIGN,false,['sign']);
 return 'vapid t='+head+'.'+b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,text.encode(head)))+', k='+keys.publicKey;
}
/** 'ok', 'gone' bila perangkat sudah tidak berlangganan, atau 'fail'. */
export async function push(device,message,keys,subject,send=fetch){
 if(!pushHost(device.endpoint))return 'gone';
 const r=await send(device.endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:await authorization(device.endpoint,keys,subject),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'high'},body:await encrypt(JSON.stringify(message),device)});
 await r.body?.cancel();if(r.ok)return 'ok';if(r.status===404||r.status===410)return 'gone';
 console.error('Push ditolak',new URL(device.endpoint).hostname,r.status);return 'fail';
}
