// RKMN8 service worker: push notifications + offline app shell.
const CACHE = 'rkmn8-v5';
// Unread count for the red badge on the home-screen icon. Kept in its own cache so it survives the worker stopping.
const BADGE = 'rkmn8-badge';
const SHELL = ['/', '/index.html', '/logo.png', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== BADGE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first for pages, cache first for built assets. Never cache API calls.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/index.html')));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/logo.png') {
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })),
    );
  }
});

// Adds one to the icon badge (iPhone home-screen app on iOS 16.4+, Android, desktop). The app clears it when opened.
async function bumpBadge() {
  if (!self.navigator.setAppBadge) return;
  try {
    const c = await caches.open(BADGE);
    const hit = await c.match('/count');
    const n = (hit ? Number(await hit.text()) || 0 : 0) + 1;
    await c.put('/count', new Response(String(n)));
    await self.navigator.setAppBadge(n);
  } catch { /* a badge is nice to have, never block the notification */ }
}

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(
    self.registration.showNotification(d.title || 'RKMN8', {
      body: d.body || '',
      tag: d.tag,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: d.url || '/' },
      vibrate: [80, 40, 80],
    }).then(bumpBadge),
  );
});

// A browser rotated or dropped this device's subscription. The app re-saves it on next launch (refreshPush).
self.addEventListener('pushsubscriptionchange', () => {});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) { c.navigate(target); return c.focus(); }
      }
      return self.clients.openWindow(target);
    }),
  );
});
