// Ruang Finansial — deployment pada domain tersendiri (root).
// Identitas cache khusus aplikasi; data IndexedDB tidak diubah.
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'rf-simple-real-' + encodeURIComponent(SCOPE.pathname) + '-';
const CACHE = PREFIX + '1.2.0-domain-r1';
const SHELL = [
  './', './index.html', './style.css', './app.mjs',
  './engine.mjs', './storage.mjs', './migration.mjs',
  './legacy-engine.mjs', './export.mjs',
  './manifest.webmanifest', './icons/icon-192.png',
  './icons/icon-512.png'
];
const ASSETS = new Set(SHELL.map(path => new URL(path, SCOPE).href));
const INDEX = new URL('./index.html', SCOPE).href;
const MANIFEST = new URL('./manifest.webmanifest', SCOPE).href;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll([...ASSETS].map(url =>
        new Request(url, { cache: 'reload' })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(PREFIX) && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== SCOPE.origin ||
    !url.pathname.startsWith(SCOPE.pathname)
  ) return;

  // Jangan tangani halaman/aset aplikasi lain di luar daftar ini.
  if (event.request.mode === 'navigate') {
    if (url.pathname !== SCOPE.pathname &&
        url.pathname !== new URL(INDEX).pathname) return;
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.open(CACHE).then(cache => cache.match(INDEX))
      )
    );
    return;
  }

  if (!ASSETS.has(url.href)) return;

  // Utamakan manifest terkini agar identitas instalasi tetap konsisten.
  if (url.href === MANIFEST) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(event.request, { cache: 'no-cache' });
        if (response.ok) {
          await cache.put(MANIFEST, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        return await cache.match(MANIFEST) || Response.error();
      }
    })());
    return;
  }

  event.respondWith(
    caches.open(CACHE)
      .then(cache => cache.match(event.request))
      .then(response => response ?? fetch(event.request))
  );
});
