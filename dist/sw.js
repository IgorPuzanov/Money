const cachePrefix = 'my-wallet-app:';
const cacheName = cachePrefix + 'v4';
const assets = [
  './', './app.js', './loan-math.js', './loans.js', './reminders.js', './categories.js', './documents.js', './appearance.js', './style.css', './appearance.css',
  './logo.svg', './install.js', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './vendor/jsQR-1.4.0.js'
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET' || !assets.includes(request.url)) return;

  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(request)) || Response.error();
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL('#reminders', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients=>{
    const existing = clients.find(client=>client.url.startsWith(self.registration.scope));
    if(existing){
      await existing.navigate(target);
      return existing.focus();
    }
    return self.clients.openWindow(target);
  }));
});
