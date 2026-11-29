// Offline support for M-fuga.
// The app shell (page, scripts, styles, icons) is saved the moment this worker installs, and refreshed on every visit.
// Farm data is handled inside the app (a saved copy plus a queue of entries waiting to upload).
const V = 'bfm-v5'
const EXTRA = ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/favicon.png', '/apple-touch-icon.png']
const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>M-fuga</title><style>body{font:16px/1.5 system-ui,sans-serif;background:#F6F3EA;color:#1F2A1E;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}
main{max-width:360px}h1{color:#2F5D3A}button{font:inherit;font-weight:600;padding:12px 20px;border:0;border-radius:10px;background:#E9A23B;color:#2A1C04}</style></head>
<body><main><h1>M-fuga</h1><p>You are offline, and this phone has not saved the app yet.</p>
<p>Connect to the internet, open M-fuga once, then try again.</p><button onclick="location.reload()">Try again</button></main></body></html>`

// Chrome refuses to show a saved response that came from a redirect, so hand out a clean copy
function clean(res) {
  if (!res || !res.redirected) return res
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers })
}

async function saveShell() {
  const c = await caches.open(V)
  const res = await fetch('/', { cache: 'reload' })
  if (!res.ok) return
  const html = await res.clone().text()
  await c.put('/', clean(res))
  const urls = new Set(html.match(/\/assets\/[\w\-.]+\.(?:js|css)/g) || [])
  EXTRA.forEach(u => urls.add(u))
  await Promise.allSettled([...urls].map(u => c.add(u)))
}

self.addEventListener('install', e => {
  e.waitUntil(saveShell().catch(() => {}).then(() => self.skipWaiting()))
})
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())
))

self.addEventListener('fetch', e => {
  const r = e.request
  if (r.method !== 'GET') return
  const u = new URL(r.url)
  if (u.origin !== location.origin || u.pathname.startsWith('/_serverFn')) return
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(r)
        if (res.ok && res.type === 'basic') { const c = await caches.open(V); c.put(u.origin + u.pathname, res.clone()) }
        return res
      } catch (_) {
        const hit = (await caches.match(u.origin + u.pathname)) || (await caches.match('/', { ignoreSearch: true }))
        return hit ? clean(hit) : new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
      }
    })())
    return
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => {
    if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)) }
    return res
  })))
})

// The app also sends the list of files it has loaded, so nothing is missed
self.addEventListener('message', e => {
  const d = e.data || {}
  if (d.type !== 'precache') return
  e.waitUntil(caches.open(V).then(c => Promise.allSettled((d.urls || []).map(u => c.add(u)))))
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
