/* PanTrade B2B — offline service worker (v10).
   Strategy:
   - HTML navigation (/, /index.html, any navigation request): NETWORK-FIRST.
     A fresh deploy is always tried from the network first, so a new release
     can never be hidden behind a stale cached shell (no more white screens
     after a redeploy). The cached index.html is used ONLY when offline.
   - /assets/ (hashed JS/CSS): CACHE-FIRST — content hashes change on every
     build, so a cached asset can never be stale.
   - /products/ (local product photos): RUNTIME cache-first ONLY — never
     precached at install (102 photos would bloat the install); each photo is
     cached on first fetch, i.e. when the user scrolls to it.
   - Other same-origin GETs (manifest, icons): network-first with cache
     fallback, so they stay fresh but still work offline.
   Bump CACHE on every release so old caches are deleted on activate.
   Never intercepts Firebase / Google / WhatsApp (cross-origin) calls. */
const CACHE = 'pantrade-b2b-v10'
const CORE = [
  '/',
 '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
]
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  )
  self.clients.claim()
})
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return
  const url = new URL(e.request.url)
  // Same-origin GETs only — never intercept Firebase / Google / WhatsApp calls.
  if (url.origin !== self.location.origin) return

  const isNavigation = e.request.mode === 'navigate'
    || url.pathname === '/'
    || url.pathname.endsWith('.html')
  const isAsset = url.pathname.startsWith('/assets/')
  const isProductImage = url.pathname.startsWith('/products/')

  // --- /assets/: cache-first (hashed filenames are immutable) ---
  if (isAsset) {
    e.respondWith(
      caches.match(e.request).then((hit) => {
        if (hit) return hit
        return fetch(e.request).then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {})
          }
          return res
        })
      }),
    )
    return
  }

  // --- /products/: runtime cache-first (never precached at install) ---
  if (isProductImage) {
    e.respondWith(
      caches.match(e.request).then((hit) => {
        if (hit) return hit
        return fetch(e.request).then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {})
          }
          return res
        })
      }),
    )
    return
  }

  // --- HTML navigation: network-first, cached shell only when offline ---
  if (isNavigation) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put('/index.html', copy)).catch(() => {})
          }
          return res
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  // --- Other same-origin GETs: network-first, cache fallback ---
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {})
        }
        return res
      })
      .catch(() => caches.match(e.request)),
  )
})
