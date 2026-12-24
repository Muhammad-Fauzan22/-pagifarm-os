// PagiFarm OS — build-versioned cache, static public assets only.
// Install does not replace a running tab; explicit single-window approval activates an update.
const CACHE_NAME = 'pagifarm-shell-__PAGIFARM_RELEASE__';
const RELEASE = /* GENERATED_RELEASE */ null;
const SHELL = [
  /* GENERATED_ASSETS */
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(
    SHELL.map(url => new Request(url, { cache: 'reload' }))
  )));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('pagifarm-shell-') && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

// Waiting worker responds only to same-origin window clients. Never clear app storage.
self.addEventListener('message', event => {
  const port=event.ports[0], msg=event.data;
  if(!port || !msg || !event.source || event.source.type!=='window')return;
  if(msg.type==='PF_RELEASE_INFO'){port.postMessage(RELEASE);return;}
  if(msg.type!=='PF_ACTIVATE_RELEASE'||msg.revision!==RELEASE.revision)return;
  event.waitUntil((async()=>{
    const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>c.url.startsWith(self.registration.scope));
    if(windows.length!==1||windows[0].id!==event.source.id){
      port.postMessage({ok:false,reason:'other-windows'});return;
    }
    port.postMessage({ok:true});
    await self.skipWaiting();
  })().catch(()=>port.postMessage({ok:false,reason:'activation'})));
});

// Setiap kiriman harus menampilkan notifikasi; peramban mencabut izin aplikasi yang diam saja.
const localPath=v=>typeof v==='string'&&/^\/(?![\/\\])/.test(v)?v:'/notifikasi';
self.addEventListener('push', event => {
  let m={};try{m=event.data?.json()??{};}catch{/* isi rusak tetap ditampilkan sebagai pemberitahuan umum */}
  event.waitUntil(self.registration.showNotification(String(m.title||'PagiFarm'),{
    body:String(m.body||'Ada pemberitahuan baru.'),tag:m.tag?String(m.tag):undefined,icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',lang:'id',data:{link:localPath(m.link)}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const link=localPath(event.notification.data?.link);
  event.waitUntil((async()=>{
    const open=(await self.clients.matchAll({type:'window'})).find(c=>c.url.startsWith(self.registration.scope));
    if(!open)return self.clients.openWindow(link);
    await open.focus();open.postMessage({type:'PF_OPEN',link});
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/.netlify/') || url.pathname.includes('supabase')) return;

  if (request.mode === 'navigate') {
    // Never store arbitrary navigation responses (only the build's index.html was cached).
    // Keep all controlled pages on the same installed release until activation.
    event.respondWith((async()=>{
      const cached = await (await caches.open(CACHE_NAME)).match('/index.html');
      if(cached)return cached;
      return fetch(request).catch(()=>new Response('Aplikasi belum siap digunakan offline.', { status: 503 }));
    })());
    return;
  }

  const isHashedAsset = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/.test(url.pathname);
  if (url.search || (!SHELL.includes(url.pathname) && !isHashedAsset) || url.pathname === '/index.html') return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    const type = response.headers.get('content-type') || '';
    // Netlify SPA fallback can return HTML for missing JS. Never cache this as an asset.
    if (response.status === 200 && response.type === 'basic' && !type.includes('text/html') &&
        !/no-store|private/i.test(response.headers.get('cache-control') || '')) {
      try { await cache.put(request, response.clone()); } catch { /* quota failure must not block online use */ }
    }
    return response;
  })());
});
