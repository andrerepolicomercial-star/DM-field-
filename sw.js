const CACHE = 'dm-field-novos-negocios-v20261228-v160-facets-commercial';
const ASSETS = ['./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./favicon.svg','./favicon.ico','./favicon-32.png','./icon.svg','./firebase-config.js','./firebase-sync.js','./coverage.js','./dm-light.css','./visit-ledger.js','./rota-official.js','./dm-facets.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(path => new Request(path, {cache:'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('dm-field-novos-negocios-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if(e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  if(e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  if(/\/(firebase-(config|sync)|coverage|rota-official|dm-facets)\.js$|\/dm-light\.css$/.test(new URL(e.request.url).pathname)){e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request,{ignoreSearch:true})));return;}
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
