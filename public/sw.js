const cacheName='museslife-__BUILD__';
const files=__ASSET_LIST__;
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(list=>Promise.all(list.filter(k=>k.startsWith('museslife-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||!files.includes(u.pathname)) return;
  e.respondWith(caches.open(cacheName).then(async c=>(await c.match(u.pathname))||fetch(e.request)));
});
