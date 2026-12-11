/* Caches the app shell so RodaKu opens fast and installs on the home screen. Data is never cached here:
   all requests to other origins (Supabase) go straight to the network. Bump CACHE when you deploy a new version. */
const CACHE = 'rodaku-v2';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/lib.js', 'js/data.js', 'js/ui.js', 'js/app.js', 'vendor/supabase.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((k) => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match('index.html'))));
});
