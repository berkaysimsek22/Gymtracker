// Uygulama kabuğu çevrimdışı açılsın diye saklanır. Sayfa her zaman önce ağdan
// istenir, böylece yeni sürüm ilk açılışta gelir; saklanan kopya yalnız bağlantı
// yokken ya da ağ 4 saniyede yanıt vermezse kullanılır.
const SHELL = 'lockin-shell-v9';
const FONTS = 'lockin-fonts-v1';
const DATA = 'lockin-data-v1'; // gym_tracker.html yönetir
const PAGE = 'gym_tracker.html';
const FILES = [PAGE, 'privacy.html', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'vendor/supabase-js-2.121.0.js', 'vendor/chart-4.4.4.js',
  'exercise-anim.js', 'exercise-info.js', 'program-builder.js', 'muscle-map.js', 'food-db.js', 'cycle.js', 'form-coach.js'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = [SHELL, FONTS, DATA];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function pageFirstFromNetwork(url) {
  const cache = await caches.open(SHELL);
  const file = url.pathname.split('/').pop() || PAGE;
  const cached = await cache.match(new URL(file, self.registration.scope).href);
  const network = fetch(url.href, { cache: 'no-cache' }).then(res => {
    if (res.ok) cache.put(new URL(file, self.registration.scope).href, res.clone());
    return res;
  });
  if (!cached) return network;
  network.catch(() => {});
  return Promise.race([
    network.catch(() => cached),
    new Promise(ok => setTimeout(() => ok(cached), 4000)),
  ]);
}

async function cacheFirst(request, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(cacheFirst(request, FONTS));
  } else if (url.origin !== self.location.origin) {
    return; // Supabase, Gemini, GIF'ler: tarayıcı kendisi istesin
  } else if (request.mode === 'navigate') {
    e.respondWith(pageFirstFromNetwork(url));
  } else {
    // vendor/ dosyalarının adında sürüm var; ikonlar ve manifest SHELL adıyla yenilenir.
    e.respondWith(cacheFirst(request, SHELL));
  }
});
