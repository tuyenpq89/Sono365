const RELEASE = '1.12.5';
const CACHE_NAME = 'sono365-shell-' + RELEASE;
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg?v=' + RELEASE, './i18n.js?v=' + RELEASE, './export-xlsx.js?v=' + RELEASE, './logo.svg?v=' + RELEASE, './logo-en.svg?v=' + RELEASE, './icon-192.png', './icon-512.png', './icon-180.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS.map(path => new Request(new URL(path, self.location.href), {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('sono365-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const url = new URL(event.request.url);
        url.searchParams.set('__sono_release', RELEASE);
        const response = await fetch(url.href, {cache:'no-store', credentials:'same-origin'});
        if (!response.ok) throw new Error('Navigation unavailable');
        await cache.put(event.request, response.clone());
        return response;
      } catch (_) {
        return (await cache.match(event.request)) || (await cache.match(new URL('./index.html', self.location.href).href)) || Response.error();
      }
    })());
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then(async cache => (await cache.match(event.request)) || fetch(event.request)));
});
self.addEventListener('message', event => {
  if (event.data?.type === 'SONO_GET_VERSION' && event.ports?.[0]) event.ports[0].postMessage({version: RELEASE});
});
