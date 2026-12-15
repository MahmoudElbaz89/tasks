const CACHE_NAME = 'studyflow-pwa-v5'
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './assets/css/app.css?v=5',
  './assets/js/i18n.js?v=5',
  './assets/js/utils.js?v=5',
  './assets/js/store.js?v=5',
  './assets/js/smart.js?v=5',
  './assets/js/pomodoro.js?v=5',
  './assets/js/sync.js?v=5',
  './assets/js/views.js?v=5',
  './assets/js/app.js?v=5'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.hostname.includes('firebaseio.com') || url.hostname.includes('gstatic.com')) return

  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.status === 200 && url.origin === self.location.origin) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
        }
        return response
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
  )
})
