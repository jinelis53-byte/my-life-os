/* My Life OS service worker: offline app shell + push notifications. */
const V = 'mlos-v1';
const SHELL = ['/', '/index.html', '/pwa.js', '/config.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mlos-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) {
    // Google Fonts only: stale-while-revalidate. Supabase and other origins are never touched.
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
      e.respondWith(caches.open(V).then(async c => {
        const m = await c.match(r);
        const f = fetch(r).then(x => { if (x.ok) c.put(r, x.clone()); return x; }).catch(() => m);
        return m || f;
      }));
    }
    return;
  }
  if (u.pathname.startsWith('/api/')) return; // never cache API calls
  e.respondWith(
    fetch(r).then(x => {
      if (x.ok) { const cp = x.clone(); caches.open(V).then(c => c.put(r, cp)); }
      return x;
    }).catch(() =>
      caches.match(r, { ignoreSearch: r.mode === 'navigate' }).then(m => m || (r.mode === 'navigate' ? caches.match('/index.html') : Response.error()))
    )
  );
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { d = { title: 'My Life OS', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'My Life OS', {
    body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: d.tag, data: { url: d.url || '/?source=push' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) return c.focus();
    return clients.openWindow(url);
  }));
});
