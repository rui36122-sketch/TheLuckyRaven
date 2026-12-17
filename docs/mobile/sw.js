const CACHE_NAME = 'tlr-mobile-v3.4.1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './catalog.js',
  './engine.js',
  './casino.js',
  './pets.js',
  './midnight.js',
  './app.js',
  './manifest.webmanifest',
  './assets/items_sheet.png',
  './assets/ui_sheet.png',
  './assets/pets_sheet.png',
  './assets/mobs_sheet.png',
  './assets/npc_hippo.jpg',
  './assets/npc_vulture.jpg',
  './assets/npc_rattlesnake.jpg',
  './assets/npc_dove.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((c) => c.put(e.request, clone));
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
