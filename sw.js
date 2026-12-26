const CACHE='asb-dienstbuch-shell-v019';
const STATIC=['./index.html','./cloud.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./maskable-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(STATIC)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('asb-dienstbuch-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url),base=new URL(self.registration.scope);
 if(req.method!=='GET'||u.origin!==base.origin)return;
 const path=u.pathname;
 if(req.mode==='navigate'&&(path===base.pathname||path===base.pathname+'index.html')){
  event.respondWith((async()=>{const cache=await caches.open(CACHE),key=new URL('./index.html',base).href;
   return await cache.match(key)||fetch(key,{cache:'no-store'})
  })());return;
 }
 if(u.search||!STATIC.some(f=>new URL(f,base).pathname===path))return;
 event.respondWith(caches.open(CACHE).then(async c=>await c.match(req)||fetch(req)));
});
