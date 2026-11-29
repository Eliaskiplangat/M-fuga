// Offline support: keeps the app shell and static files so the app opens without signal.
// Farm data is handled in the app itself (cached copy plus a queue of entries to upload).
const V = 'bfm-v3'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())
))
self.addEventListener('fetch', e => {
  const r = e.request
  if (r.method !== 'GET') return
  const u = new URL(r.url)
  if (u.origin !== location.origin || u.pathname.startsWith('/_serverFn')) return
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); return res })
      .catch(() => caches.match(r).then(m => m || caches.match('/', { ignoreSearch: true }))))
    return
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {
    if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)) }
    return res
  })))
})

// Push alerts sent by the daily reminder function, shown even when the app is closed
self.addEventListener('push', e => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch (_) { /* not JSON */ }
  e.waitUntil(self.registration.showNotification(d.title || 'M-fuga', {
    body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url || '/' },
  }))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || '/'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { if (c.navigate) c.navigate(url); return c.focus() } }
    return self.clients.openWindow(url)
  }))
})

// The app sends the list of files it just loaded, so they are saved for offline use straight away
// (otherwise the first visit would not be saved until a second visit).
self.addEventListener('message', e => {
  const d = e.data || {}
  if (d.type !== 'precache') return
  e.waitUntil(caches.open(V).then(c => Promise.allSettled((d.urls || []).map(u => c.add(u)))))
})
